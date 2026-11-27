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
        major: 'Kedokteran',
        description: 'Good at Math, need help in Physics, friendly person.',
        whatsapp: '+628123456',
      }),
    });
    assert.equal(badMajorRes.status, 400);

    // 4. Optional description defaults to "this user doesnt have any description yet"
    const userARes = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Tester Alpha',
        college: 'ITB',
        major: 'Teknik Informatika',
        description: '',
        whatsapp: '+6281111111',
        instagram: '@alpha.itb',
      }),
    });
    assert.equal(userARes.status, 201);
    const { profile: userA } = await userARes.json();
    assert.equal(userA.description, 'this user doesnt have any description yet');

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

    // 5. Personal DM request before friendship: B must accept A's DM request before replying
    const dmSendRes = await fetch(`${baseUrl}/api/chat/direct/${userB.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userA.id },
      body: JSON.stringify({ content: 'Halo Beta, mau belajar bareng?' }),
    });
    assert.equal(dmSendRes.status, 201);
    const dmSendJson = await dmSendRes.json();
    assert.equal(dmSendJson.thread.status, 'pending');
    assert.ok(dmSendJson.message.created_at);

    // B sees pending incoming thread requiring acceptance
    const bThreadsRes = await fetch(`${baseUrl}/api/chat/direct`, {
      headers: { 'x-user-id': userB.id },
    });
    assert.equal(bThreadsRes.status, 200);
    const bThreadsJson = await bThreadsRes.json();
    const pendingThread = bThreadsJson.threads.find((t: { partner_id: string }) => t.partner_id === userA.id);
    assert.ok(pendingThread);
    assert.equal(pendingThread.requires_acceptance, true);

    // B cannot reply before accepting
    const bReplyBlocked = await fetch(`${baseUrl}/api/chat/direct/${userA.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userB.id },
      body: JSON.stringify({ content: 'Harusnya belum bisa' }),
    });
    assert.equal(bReplyBlocked.status, 403);

    // B accepts DM request
    const acceptDmRes = await fetch(`${baseUrl}/api/chat/direct/${pendingThread.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userB.id },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(acceptDmRes.status, 200);

    // Now B can reply
    const bReplyOk = await fetch(`${baseUrl}/api/chat/direct/${userA.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userB.id },
      body: JSON.stringify({ content: 'Halo Alpha, ayo!' }),
    });
    assert.equal(bReplyOk.status, 201);

    // 6. All Chat test
    const allPostRes = await fetch(`${baseUrl}/api/chat/all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userA.id },
      body: JSON.stringify({ content: 'Pesan publik dari Alpha' }),
    });
    assert.equal(allPostRes.status, 201);
    const allGetRes = await fetch(`${baseUrl}/api/chat/all`);
    assert.equal(allGetRes.status, 200);
    const allGetJson = await allGetRes.json();
    assert.ok(allGetJson.messages.some((m: { content: string; created_at: string }) => m.content === 'Pesan publik dari Alpha' && Boolean(m.created_at)));

    // 7. Friend request privacy gating
    const listBefore = await fetch(`${baseUrl}/api/profiles`, {
      headers: { 'x-user-id': userA.id },
    });
    const beforeJson = await listBefore.json();
    const bBefore = beforeJson.profiles.find((p: { id: string }) => p.id === userB.id);
    assert.ok(bBefore);
    assert.equal(bBefore.whatsapp, undefined);
    assert.equal(bBefore.instagram, undefined);
    assert.equal(bBefore.friend_status, 'none');

    const reqRes = await fetch(`${baseUrl}/api/friend-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userA.id },
      body: JSON.stringify({ receiver_id: userB.id }),
    });
    assert.equal(reqRes.status, 201);
    const { request: friendReq } = await reqRes.json();

    const acceptRes = await fetch(`${baseUrl}/api/friend-requests/${friendReq.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userB.id },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(acceptRes.status, 200);

    const listAfter = await fetch(`${baseUrl}/api/profiles`, {
      headers: { 'x-user-id': userA.id },
    });
    const afterJson = await listAfter.json();
    const bAfter = afterJson.profiles.find((p: { id: string }) => p.id === userB.id);
    assert.equal(bAfter.friend_status, 'accepted');
    assert.equal(bAfter.whatsapp, '+6282222222');
    assert.equal(bAfter.instagram, '@beta.its');

    // 8. Delete Account removes profile from buddies
    const delARes = await fetch(`${baseUrl}/api/profiles/${userA.id}`, {
      method: 'DELETE',
      headers: { 'x-user-id': userA.id },
    });
    assert.equal(delARes.status, 200);
    const delBRes = await fetch(`${baseUrl}/api/profiles/${userB.id}`, {
      method: 'DELETE',
      headers: { 'x-user-id': userB.id },
    });
    assert.equal(delBRes.status, 200);

    const listAfterDel = await fetch(`${baseUrl}/api/profiles`);
    const afterDelJson = await listAfterDel.json();
    assert.equal(afterDelJson.profiles.some((p: { id: string }) => p.id === userA.id || p.id === userB.id), false);

    // 9. Check events endpoint & scope filters
    const evRes = await fetch(`${baseUrl}/api/events`);
    assert.equal(evRes.status, 200);
    const evJson = await evRes.json();
    assert.ok(Array.isArray(evJson.events) && evJson.events.length >= 3);
    for (const ev of evJson.events) {
      assert.ok(['Hackathon', 'Bootcamp', 'Scholarship', 'Competition'].includes(ev.category));
      assert.ok(ev.registration_date);
      assert.ok(ev.price);
      assert.ok(['National', 'International', 'Regional'].includes(ev.scope));
      assert.ok(['Online', 'Offline'].includes(ev.mode));
      assert.ok(ev.location_detail);
      assert.ok(ev.source_url.startsWith('http'));
    }

    const natRes = await fetch(`${baseUrl}/api/events?scope=National`);
    assert.equal(natRes.status, 200);
    const natJson = await natRes.json();
    for (const ev of natJson.events) {
      assert.equal(ev.scope, 'National');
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
