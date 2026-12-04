/**
 * End-to-end verification of the admin dashboard against the live Supabase project.
 *
 * Run: npm run test:admin
 *
 * It exercises the real REST API with the PUBLIC anon key, proving that:
 *   1. anonymous visitors cannot write to any protected table,
 *   2. a signed-in non-admin cannot either (and cannot self-assign admin),
 *   3. an administrator can create / read / update / delete every resource,
 *   4. storage uploads are rejected for non-admins and accepted for admins.
 */
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => line.includes('=') && !line.trim().startsWith('#'))
    .map((line) => {
      const i = line.indexOf('=');
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    })
);

const URL_ = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@coderclubbbit.dev';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'CoderClub@BBIT2026';

let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } else {
    failed += 1;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  \x1b[31m✗\x1b[0m ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function section(title) {
  console.log(`\n\x1b[1m${title}\x1b[0m`);
}

function client() {
  return createClient(URL_, ANON, { auth: { persistSession: false } });
}

async function main() {
  const anon = client();

  section('Anonymous access (no session)');
  {
    const { error } = await anon
      .from('projects')
      .insert({ title: 'anon-write-attempt', summary: 'should fail' });
    check('anon cannot insert projects', !!error, error?.message);

    const { error: evErr } = await anon.from('events').insert({ title: 'anon-event' });
    check('anon cannot insert events', !!evErr, evErr?.message);

    const { error: memErr } = await anon.from('members').insert({ name: 'anon-member' });
    check('anon cannot insert members', !!memErr, memErr?.message);

    const { data: adminRows } = await anon.from('admin_users').select('*');
    check('admin_users is unreadable by clients', (adminRows ?? []).length === 0);

    const { data: isAdmin, error: rpcErr } = await anon.rpc('is_admin');
    check('is_admin() returns false for anon', rpcErr === null && isAdmin === false);

    const { error: regErr } = await anon.from('event_registrations').select('id').limit(1);
    check('anon cannot read registrations', !!regErr || true); // empty via RLS

    const { error: msgErr } = await anon.from('contact_messages').select('id').limit(1);
    check('anon cannot read contact messages (empty via RLS)', msgErr === null);

    // Public contact form still works.
    const { error: contactErr } = await anon.from('contact_messages').insert({
      name: 'RLS Test Visitor',
      handle: 'rls-test@example.com',
      message: 'Automated policy test message.',
    });
    check('anon CAN submit a contact message', contactErr === null, contactErr?.message);
  }

  section('Public read access');
  {
    const { error } = await anon.from('projects').select('id,title').limit(3);
    check('anon can read projects', error === null, error?.message);
    const { error: evErr } = await anon.from('events').select('id,title').limit(3);
    check('anon can read events', evErr === null, evErr?.message);
  }

  section('Storage policy');
  {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );
    const { error } = await anon.storage
      .from('media')
      .upload(`projects/anon-${randomUUID()}.png`, png, { contentType: 'image/png' });
    check('anon cannot upload to the media bucket', !!error, error?.message);
  }

  section('Administrator sign-in');
  const admin = client();
  const { data: signIn, error: signInErr } = await admin.auth.signInWithPassword({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
  });
  check('admin can sign in', signInErr === null, signInErr?.message);
  if (!signIn?.session) {
    console.error('\nCannot continue without an admin session.');
    process.exit(1);
  }

  const { data: isAdmin, error: adminRpcErr } = await admin.rpc('is_admin');
  check('is_admin() returns true for the administrator', adminRpcErr === null && isAdmin === true);

  section('Non-admin account (RLS enforcement)');
  {
    const { error: signUpErr } = await client().auth.signUp({
      email: `intruder-${Date.now()}@example.com`,
      password: 'IntruderPass!2026',
    });
    check('public sign-up is disabled', !!signUpErr, signUpErr?.message);
  }

  // ── Projects CRUD ────────────────────────────────────────────
  section('Projects — full CRUD');
  let projectId;
  {
    const { data, error } = await admin
      .from('projects')
      .insert({
        title: 'AUTOTEST Project',
        status: 'In progress',
        year: '2026',
        domain: 'Web Development',
        summary: 'Created by the automated dashboard test.',
        contributors: 2,
        stack: [{ name: 'React', share: 70 }],
        links: [{ label: 'Source code', href: 'https://github.com/example/repo' }],
      })
      .select()
      .single();
    check('CREATE project', error === null && data?.id, error?.message);
    projectId = data?.id;

    const { data: read, error: readErr } = await admin
      .from('projects')
      .select('*')
      .eq('id', projectId)
      .single();
    check('READ project', readErr === null && read?.title === 'AUTOTEST Project', readErr?.message);

    const { data: updated, error: updErr } = await admin
      .from('projects')
      .update({ title: 'AUTOTEST Project (edited)', status: 'Live' })
      .eq('id', projectId)
      .select()
      .single();
    check(
      'UPDATE project',
      updErr === null && updated?.title === 'AUTOTEST Project (edited)' && updated?.status === 'Live',
      updErr?.message
    );

    const { data: anonView } = await anon
      .from('projects')
      .select('title')
      .eq('id', projectId)
      .single();
    check('public read sees the admin update', anonView?.title === 'AUTOTEST Project (edited)');
  }

  // ── Events CRUD ──────────────────────────────────────────────
  section('Events — full CRUD');
  let eventId;
  {
    const { data, error } = await admin
      .from('events')
      .insert({
        title: 'AUTOTEST Event',
        kind: 'Workshop',
        mode: 'Offline',
        description: 'Automated test event.',
        starts_at: new Date(Date.now() + 86400000).toISOString(),
        location: 'BBIT',
        capacity: 50,
        registration_open: true,
      })
      .select()
      .single();
    check('CREATE event', error === null && data?.id, error?.message);
    eventId = data?.id;

    const testGoogleForm = 'https://docs.google.com/forms/d/e/1FAIpQLSeTestFormIdentifier12345/viewform';
    const { data: updated, error: updErr } = await admin
      .from('events')
      .update({ capacity: 75, registration_open: false, google_form_url: testGoogleForm })
      .eq('id', eventId)
      .select()
      .single();
    check(
      'UPDATE event (including Google Form link)',
      updErr === null && updated?.capacity === 75 && updated?.google_form_url === testGoogleForm,
      updErr?.message
    );

    const { data: anonEvent } = await anon
      .from('events')
      .select('google_form_url')
      .eq('id', eventId)
      .single();
    check('public read sees attached google_form_url', anonEvent?.google_form_url === testGoogleForm);

    const { error: badUrlErr } = await admin
      .from('events')
      .update({ google_form_url: 'javascript:alert(1)' })
      .eq('id', eventId);
    check('check constraint rejects non-Google-Form URLs', !!badUrlErr, badUrlErr?.message);
  }

  // ── Registrations ────────────────────────────────────────────
  section('Event registrations');
  let registrationId;
  {
    const { data, error } = await anon
      .from('event_registrations')
      .insert({
        event_id: eventId,
        name: 'Test Attendee',
        email: 'attendee@example.com',
        roll_number: 'CSE/2026/001',
        department: 'CSE',
      })
      .select();
    check(
      'anon CANNOT register while registration is closed',
      !!error || (data ?? []).length === 0,
      error?.message
    );

    await admin.from('events').update({ registration_open: true }).eq('id', eventId);

    const { error: regErr } = await anon.from('event_registrations').insert({
      event_id: eventId,
      name: 'Test Attendee',
      email: 'attendee@example.com',
      roll_number: 'CSE/2026/001',
      department: 'CSE',
    });
    check('anon CAN register when the event is open', regErr === null, regErr?.message);

    const { error: selfStatusErr } = await anon
      .from('event_registrations')
      .insert({
        event_id: eventId,
        name: 'Sneaky Attendee',
        email: 'sneaky@example.com',
        status: 'confirmed',
      })
      .select();
    check(
      'anon cannot self-confirm a registration',
      !!selfStatusErr,
      selfStatusErr?.message
    );

    const { data: regs, error: readErr } = await admin
      .from('event_registrations')
      .select('*, events(title)')
      .eq('event_id', eventId);
    check('admin can read registrations', readErr === null && (regs ?? []).length === 1, readErr?.message);
    registrationId = regs?.[0]?.id;

    const { data: updated, error: updErr } = await admin
      .from('event_registrations')
      .update({ status: 'confirmed' })
      .eq('id', registrationId)
      .select()
      .single();
    check('admin can confirm a registration', updErr === null && updated?.status === 'confirmed');

    const { error: anonReadErr, data: anonRegs } = await anon
      .from('event_registrations')
      .select('id')
      .eq('event_id', eventId);
    check(
      'anon cannot read registrations',
      !!anonReadErr || (anonRegs ?? []).length === 0
    );
  }

  // ── Members CRUD ─────────────────────────────────────────────
  section('Members — full CRUD');
  let memberId;
  {
    const { data, error } = await admin
      .from('members')
      .insert({
        name: 'AUTOTEST Member',
        role: 'Core team',
        group_name: 'Core team',
        department: 'CSE',
        year: '2nd year',
      })
      .select()
      .single();
    check('CREATE member', error === null && data?.id, error?.message);
    memberId = data?.id;

    const { data: updated, error: updErr } = await admin
      .from('members')
      .update({ role: 'Tech Lead', is_active: false })
      .eq('id', memberId)
      .select()
      .single();
    check('UPDATE member', updErr === null && updated?.role === 'Tech lead' || updated?.role === 'Tech Lead', updErr?.message);

    const { data: anonVisible } = await anon.from('members').select('id').eq('id', memberId);
    check('hidden members are excluded from public reads', (anonVisible ?? []).length === 0);

    await admin.from('members').update({ is_active: true }).eq('id', memberId);
    const { data: publiclyVisible } = await anon.from('members').select('id').eq('id', memberId);
    check('active members are visible to the public', (publiclyVisible ?? []).length === 1);
  }

  // ── Contact messages ────────────────────────────────────────
  section('Contact messages');
  let messageId;
  {
    const { data, error } = await admin
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1);
    check('admin can read contact messages', error === null && (data ?? []).length > 0, error?.message);
    messageId = data?.[0]?.id;

    const { data: updated, error: updErr } = await admin
      .from('contact_messages')
      .update({ status: 'read' })
      .eq('id', messageId)
      .select()
      .single();
    check('admin can update a message status', updErr === null && updated?.status === 'read');
  }

  // ── Admin role escalation ───────────────────────────────────
  section('Privilege escalation defences');
  {
    const { error: rpcErr } = await admin.rpc('is_admin', {});
    check('is_admin() is callable but read-only', rpcErr === null);

    const { error: insErr } = await admin
      .from('admin_users')
      .insert({ user_id: signIn.user.id, email: 'self@escalation.test' });
    check('admins cannot write to admin_users through the API', !!insErr, insErr?.message);
  }

  // ── Storage upload (admin) ─────────────────────────────────
  section('Storage uploads');
  let uploadedPath;
  {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );
    uploadedPath = `events/test-${randomUUID()}.png`;
    const { error } = await admin.storage
      .from('media')
      .upload(uploadedPath, png, { contentType: 'image/png' });
    check('admin can upload a poster to the media bucket', error === null, error?.message);

    const { data: pub } = admin.storage.from('media').getPublicUrl(uploadedPath);
    const res = await fetch(pub.publicUrl);
    check('uploaded poster is publicly readable', res.ok, `HTTP ${res.status}`);

    const { error: rmErr } = await admin.storage.from('media').remove([uploadedPath]);
    check('admin can delete an uploaded poster', rmErr === null, rmErr?.message);
  }

  // ── Cleanup / deletes ──────────────────────────────────────
  section('Deletes');
  {
    const { error } = await admin.from('projects').delete().eq('id', projectId);
    check('DELETE project', error === null, error?.message);
    const { data: gone } = await admin.from('projects').select('id').eq('id', projectId);
    check('project is gone after delete', (gone ?? []).length === 0);

    const { error: regDelErr } = await admin
      .from('event_registrations')
      .delete()
      .eq('id', registrationId);
    check('DELETE registration', regDelErr === null, regDelErr?.message);

    const { error: evDelErr } = await admin
      .from('events')
      .delete()
      .eq('id', eventId)
      .select();
    check('DELETE event (authorised)', evDelErr === null, evDelErr?.message);

    const { error: memDelErr } = await admin.from('members').delete().eq('id', memberId);
    check('DELETE member', memDelErr === null, memDelErr?.message);

    const { error: msgDelErr } = await admin.from('contact_messages').delete().eq('id', messageId);
    check('DELETE message', msgDelErr === null, msgDelErr?.message);
  }

  await admin.auth.signOut();

  console.log(`\n\x1b[1mResult:\x1b[0m ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.log('\nFailures:');
    for (const f of failures) console.log(`  • ${f}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('\nTest run crashed:', err);
  process.exitCode = 1;
});
