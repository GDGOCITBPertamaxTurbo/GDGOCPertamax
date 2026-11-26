import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from './index.js';

async function runTests() {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Failed to bind test server');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Check 5 colleges endpoint
    const campusRes = await fetch(`${baseUrl}/api/campuses`);
    assert.equal(campusRes.status, 200);
    const campusJson = await campusRes.json();
    assert.deepEqual(campusJson.colleges, [
      'ITB',
      'PENS',
      'UNAIR',
      'Universitas Jember',
      'ITS',
    ]);

    // 2. Reject invalid college
    const badCollegeRes = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Student',
        college: 'UI',
        major: 'Ilmu Komputer',
        description: 'Good at Math, need help in Physics, friendly person.',
        whatsapp: '+628123456',
      }),
    });
    assert.equal(badCollegeRes.status, 400);

    // 3. Reject mismatched major for college
    const badMajorRes = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Student',
        college: 'ITB',
        major: 'Kedokteran', // UNAIR major, not ITB
        description: 'Good at Math, need help in Physics, friendly person.',
        whatsapp: '+628123456',
      }),
    });
    assert.equal(badMajorRes.status, 400);

    // 4. Create two valid profiles and test contact privacy gating
    const userARes = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Tester Alpha',
        college: 'ITB',
        major: 'Teknik Informatika',
        description: 'Good at Algorithms. Need teaching in Calculus. Character: calm and focused.',
        whatsapp: '+6281111111',
        instagram: '@alpha.itb',
      }),
    });
    assert.equal(userARes.status, 201);
    const { profile: userA } = await userARes.json();

    const userBRes = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Tester Beta',
        college: 'ITS',
        major: 'Sistem Informasi',
        description: 'Good at Calculus. Need teaching in Algorithms. Character: cheerful.',
        whatsapp: '+6282222222',
        instagram: '@beta.its',
      }),
    });
    assert.equal(userBRes.status, 201);
    const { profile: userB } = await userBRes.json();

    // Before friend request: User A cannot see User B's contact
    const listBefore = await fetch(`${baseUrl}/api/profiles`, {
      headers: { 'x-user-id': userA.id },
    });
    const beforeJson = await listBefore.json();
    const bBefore = beforeJson.profiles.find((p: { id: string }) => p.id === userB.id);
    assert.ok(bBefore);
    assert.equal(bBefore.whatsapp, undefined);
    assert.equal(bBefore.instagram, undefined);
    assert.equal(bBefore.friend_status, 'none');

    // Send friend request A -> B
    const reqRes = await fetch(`${baseUrl}/api/friend-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userA.id },
      body: JSON.stringify({ receiver_id: userB.id }),
    });
    assert.equal(reqRes.status, 201);
    const { request: friendReq } = await reqRes.json();

    // Accept friend request as User B
    const acceptRes = await fetch(`${baseUrl}/api/friend-requests/${friendReq.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userB.id },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(acceptRes.status, 200);

    // After acceptance: User A CAN see User B's contact!
    const listAfter = await fetch(`${baseUrl}/api/profiles`, {
      headers: { 'x-user-id': userA.id },
    });
    const afterJson = await listAfter.json();
    const bAfter = afterJson.profiles.find((p: { id: string }) => p.id === userB.id);
    assert.equal(bAfter.friend_status, 'accepted');
    assert.equal(bAfter.whatsapp, '+6282222222');
    assert.equal(bAfter.instagram, '@beta.its');

    // 5. Check events endpoint returns normalized Hackathons, Bootcamps, Scholarships
    const evRes = await fetch(`${baseUrl}/api/events`);
    assert.equal(evRes.status, 200);
    const evJson = await evRes.json();
    assert.ok(Array.isArray(evJson.events) && evJson.events.length >= 3);
    for (const ev of evJson.events) {
      assert.ok(['Hackathon', 'Bootcamp', 'Scholarship'].includes(ev.category));
      assert.ok(ev.registration_date);
      assert.ok(ev.price);
      assert.ok(['National', 'International', 'Regional'].includes(ev.scope));
      assert.ok(['Online', 'Offline'].includes(ev.mode));
      assert.ok(ev.location_detail);
      assert.ok(ev.source_url.startsWith('http'));
    }

    // 6. Check scope filter on events endpoint
    const natRes = await fetch(`${baseUrl}/api/events?scope=National`);
    assert.equal(natRes.status, 200);
    const natJson = await natRes.json();
    assert.ok(Array.isArray(natJson.events));
    for (const ev of natJson.events) {
      assert.equal(ev.scope, 'National');
    }

    const intlRes = await fetch(`${baseUrl}/api/events?scope=International`);
    assert.equal(intlRes.status, 200);
    const intlJson = await intlRes.json();
    assert.ok(Array.isArray(intlJson.events));
    for (const ev of intlJson.events) {
      assert.equal(ev.scope, 'International');
    }

    console.log('ALL BACKEND TESTS PASSED!');
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
