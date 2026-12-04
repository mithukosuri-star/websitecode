/** Integration checks. Run ONLY against a disposable Supabase project. */
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const {
  TEST_SUPABASE_URL,
  TEST_SUPABASE_ANON_KEY,
  TEST_ADMIN_EMAIL,
  TEST_ADMIN_PASSWORD,
  TEST_NONADMIN_EMAIL,
  TEST_NONADMIN_PASSWORD,
  TEST_ALLOW_WRITES,
} = process.env;
if (
  !TEST_SUPABASE_URL ||
  !TEST_SUPABASE_ANON_KEY ||
  !TEST_ADMIN_EMAIL ||
  !TEST_ADMIN_PASSWORD ||
  !TEST_NONADMIN_EMAIL ||
  !TEST_NONADMIN_PASSWORD ||
  TEST_ALLOW_WRITES !== 'disposable-project'
) {
  throw new Error(
    'A disposable test project, admin and non-admin credentials, and TEST_ALLOW_WRITES=disposable-project are required. See README.md.'
  );
}
const makeClient = () =>
  createClient(TEST_SUPABASE_URL, TEST_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const anon = makeClient();
const admin = makeClient();
const nonadmin = makeClient();
const marker = `test-${randomUUID()}`;
const created = { event: null, application: null, member: null, message: null };

async function signIn(client, email, password) {
  const { error } = await client.auth.signInWithPassword({ email, password });
  assert.equal(error, null, error?.message);
}

async function main() {
  await signIn(admin, TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD);
  await signIn(nonadmin, TEST_NONADMIN_EMAIL, TEST_NONADMIN_PASSWORD);
  assert.equal((await admin.rpc('is_admin')).data, true, 'test admin must be an admin');
  assert.equal((await nonadmin.rpc('is_admin')).data, false, 'test non-admin must not be an admin');

  try {
    for (const client of [anon, nonadmin]) {
      const r = await client.from('projects').insert({ title: marker });
      assert.equal(r.error?.code, '42501', 'unauthorized project insert must fail due to permissions or RLS');
      for (const table of [
        'admin_users',
        'contact_messages',
        'event_registrations',
        'join_applications',
        'members',
      ]) {
        const read = await client.from(table).select('*');
        assert.ok(
          read.error?.code === '42501' || (!read.error && read.data?.length === 0),
          `unauthorized read of ${table} must be denied or return no rows: ${read.error?.message ?? ''}`
        );
      }
    }

    // anon has ZERO base-table SELECT privileges — public reads use curated views.
    for (const table of ['projects', 'events', 'members']) {
      const direct = await anon.from(table).select('*');
      assert.equal(direct.error?.code, '42501', `anon must not select base table ${table}`);
    }
    assert.ifError((await anon.from('public_projects').select('id').limit(1)).error);
    assert.ifError((await anon.from('public_events').select('id').limit(1)).error);

    const createdEvent = await admin
      .from('events')
      .insert({ title: marker, capacity: 1, registration_open: true })
      .select('id')
      .single();
    assert.ifError(createdEvent.error);
    created.event = createdEvent.data.id;

    const directReg = await anon.from('event_registrations').insert({
      event_id: created.event,
      name: marker,
      email: `${marker}@example.com`,
    });
    assert.equal(directReg.error?.code, '42501', 'anon direct registration insert must be revoked');

    const reg1 = await anon.rpc('register_for_event', {
      p_event_id: created.event,
      p_name: 'First Registrant',
      p_email: `${marker}@example.com`,
    });
    assert.ifError(reg1.error);

    const dupReg = await anon.rpc('register_for_event', {
      p_event_id: created.event,
      p_name: 'Duplicate Case',
      p_email: `${marker.toUpperCase()}@EXAMPLE.com`,
    });
    assert.equal(dupReg.error?.code, '23505', 'case-insensitive duplicate email must be rejected');

    const overCapacity = await anon.rpc('register_for_event', {
      p_event_id: created.event,
      p_name: 'Second Registrant',
      p_email: `second-${marker}@example.com`,
    });
    assert.equal(overCapacity.error?.code, '23514', 'capacity must be enforced');

    const join = await anon.rpc('submit_join_application', {
      p_name: 'Test Applicant',
      p_email: `${marker}@example.com`,
      p_motivation: 'private test text',
    });
    assert.ifError(join.error);

    const app = await admin.from('join_applications').select('id').eq('email', `${marker}@example.com`).single();
    assert.ifError(app.error);
    created.application = app.data.id;

    const nonAdminAccept = await nonadmin.rpc('accept_application', {
      p_application_id: created.application,
      p_notes: '',
    });
    assert.equal(nonAdminAccept.error?.code, '42501', 'non-admin cannot accept applications');

    const accepted = await admin.rpc('accept_application', {
      p_application_id: created.application,
      p_notes: '',
    });
    assert.ifError(accepted.error);
    created.member = accepted.data;

    const again = await admin.rpc('accept_application', {
      p_application_id: created.application,
      p_notes: '',
    });
    assert.ifError(again.error);
    assert.equal(again.data, created.member, 'acceptance is idempotent');

    const member = await admin.from('members').select('is_active,bio').eq('id', created.member).single();
    assert.ifError(member.error);
    assert.equal(member.data.is_active, false);
    assert.equal(member.data.bio, '', 'motivation must never be copied into public bio');

    const publicMember = await anon.from('public_members').select('*').eq('id', created.member);
    assert.ifError(publicMember.error);
    assert.equal(publicMember.data.length, 0, 'inactive member is hidden');

    assert.ifError(
      (await admin.from('members').update({ is_active: true, bio: 'Curated highlight' }).eq('id', created.member))
        .error
    );
    const publicActive = await anon.from('public_members').select('*').eq('id', created.member).single();
    assert.ifError(publicActive.error);
    for (const field of ['email', 'phone'])
      assert.ok(!(field in publicActive.data), `${field} must never be public`);
    assert.equal(publicActive.data.bio, 'Curated highlight');

    const contact = await anon.rpc('submit_contact_message', {
      p_name: 'Tester',
      p_handle: marker,
      p_message: 'Hello from the disposable integration test.',
    });
    assert.ifError(contact.error);
    const msg = await admin.from('contact_messages').select('id').eq('handle', marker).single();
    assert.ifError(msg.error);
    created.message = msg.data.id;

    console.log('Integration checks passed.');
  } finally {
    // Only IDs created by this run are deleted. Never select or delete the latest row.
    for (const [table, id] of [
      ['contact_messages', created.message],
      ['join_applications', created.application],
      ['members', created.member],
      ['events', created.event],
    ]) {
      if (!id) continue;
      const { error } = await admin.from(table).delete().eq('id', id);
      if (error) {
        console.error(`Cleanup failed for ${table} ${id}: ${error.message}`);
        process.exitCode = 1;
      }
    }
    await Promise.all([admin.auth.signOut(), nonadmin.auth.signOut()]);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
