import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeConstellation3DLayout,
  extractMemberFocusTags,
  matchesConstellationFilter,
  matchesMemberSearch,
  shortMemberLabel,
} from '../src/components/constellation/constellationMath.ts';
import { CONSTELLATION_NODES } from '../src/data/clubData.ts';

function samplePublicNodes() {
  return CONSTELLATION_NODES.map((n) => ({
    id: n.id,
    memberId: n.id,
    name: n.name,
    role: n.role,
    group: n.group,
    department: n.group === 'Leadership' ? 'CSE' : '',
    year: n.group === 'Leadership' ? '4th year' : '',
    bio: n.detail,
    email: null,
    phone: null,
    githubUrl: null,
    linkedinUrl: null,
    instagramUrl: null,
    photoUrl: n.photo ?? null,
    x: n.x,
    y: n.y,
    radius: n.radius,
    connectTo: [...n.connectTo],
    showInConstellation: true,
  }));
}

test('computeConstellation3DLayout places all members in genuine 3D space without collisions', () => {
  const nodes = samplePublicNodes();
  const { spatialNodes, edges, orbitalRings } = computeConstellation3DLayout(nodes);

  assert.equal(spatialNodes.length, nodes.length);
  assert.ok(edges.length > 10);
  assert.ok(orbitalRings.length >= 4);

  // Verify genuine 3D variance across X, Y, and Z axes
  const xs = spatialNodes.map((s) => s.position[0]);
  const ys = spatialNodes.map((s) => s.position[1]);
  const zs = spatialNodes.map((s) => s.position[2]);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 8);
  assert.ok(Math.max(...ys) - Math.min(...ys) > 3.5);
  assert.ok(Math.max(...zs) - Math.min(...zs) > 6);

  // President Akash Kumar anchors the core singularity
  const akash = spatialNodes.find((s) => s.node.id === 'akash');
  assert.ok(akash?.isHub);
  assert.ok(Math.hypot(...akash.position) < 1.0);

  // Every pair of nodes maintains comfortable 3D separation
  for (let i = 0; i < spatialNodes.length; i++) {
    for (let j = i + 1; j < spatialNodes.length; j++) {
      const a = spatialNodes[i].position;
      const b = spatialNodes[j].position;
      const dist = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      assert.ok(dist > 1.5, `Nodes ${spatialNodes[i].node.id} and ${spatialNodes[j].node.id} too close: ${dist}`);
    }
  }
});

test('edges are deduplicated and symmetric across connected members', () => {
  const nodes = samplePublicNodes();
  const { edges } = computeConstellation3DLayout(nodes);
  const keys = new Set(edges.map((e) => e.key));
  assert.equal(keys.size, edges.length);
  assert.ok(keys.has('akash--surojit'));
});

test('search, filter, short labels, and focus tag extraction preserve real member info', () => {
  const nodes = samplePublicNodes();
  const akash = nodes.find((n) => n.id === 'akash');
  const munshi = nodes.find((n) => n.id === 'munshi');

  assert.ok(akash && munshi);
  assert.deepEqual(extractMemberFocusTags(akash), ['Hackathon Finalist']);
  assert.equal(shortMemberLabel(munshi), 'Munshi');
  assert.equal(matchesMemberSearch(akash, 'hackathon'), true);
  assert.equal(matchesMemberSearch(akash, 'nonexistent-xyz'), false);
  assert.equal(matchesConstellationFilter(akash, 'All'), true);
  assert.equal(matchesConstellationFilter(akash, 'Leadership'), true);
  assert.equal(matchesConstellationFilter(akash, 'Divisions'), false);
});
