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

    // 4. Reject missing or non-Gmail email when creating student account
    const missingEmailRes = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test No Gmail',
        college: 'ITB',
        major: 'Teknik Informatika',
        whatsapp: '+628111111',
      }),
    });
    assert.equal(missingEmailRes.status, 400);

    const badEmailRes = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Non Gmail',
        college: 'ITB',
        major: 'Teknik Informatika',
        email: 'student@yahoo.com',
        whatsapp: '+628111111',
      }),
    });
    assert.equal(badEmailRes.status, 400);

    // 5. Reject non-numeric WhatsApp & convert 0892... to +62-892-...
    const badWaRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Bad WA',
        college: 'ITB',
        major: 'Teknik Informatika',
        email: `badwa.${Date.now()}@gmail.com`,
        password: 'password123',
        whatsapp: '0892abc345',
      }),
    });
    assert.equal(badWaRes.status, 400);

    // 6. Optional description defaults & valid Gmail + Password registration + WA normalization
    const uniqueGmailA = `alpha.${Date.now()}@gmail.com`;
    const uniqueGmailB = `beta.${Date.now()}@gmail.com`;
    const userARes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Tester Alpha',
        college: 'ITB',
        major: 'Teknik Informatika',
        description: '',
        email: uniqueGmailA,
        password: 'secretpassword',
        whatsapp: '089234567890',
        instagram: '@alpha.itb',
      }),
    });
    assert.equal(userARes.status, 201);
    const { profile: userA } = await userARes.json();
    assert.equal(userA.description, 'this user doesnt have any description yet');
    assert.equal(userA.whatsapp, '+62-892-3456-7890');
    const hasEmailColumn = Boolean(userA.email);
    if (hasEmailColumn) {
      assert.equal(userA.email, uniqueGmailA);
      assert.equal(userA.is_gmail_verified, true);

      // Login with Gmail + Password
      const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: uniqueGmailA, password: 'wrongpassword' }),
      });
      assert.equal(badLoginRes.status, 401);

      const goodLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: uniqueGmailA, password: 'secretpassword' }),
      });
      assert.equal(goodLoginRes.status, 200);
      const { profile: loggedInA } = await goodLoginRes.json();
      assert.equal(loggedInA.id, userA.id);

      // Duplicate Gmail must be rejected (1 Gmail = 1 student account)
      const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Tester Duplicate',
          college: 'ITB',
          major: 'Teknik Informatika',
          email: uniqueGmailA,
          password: 'secretpassword',
          whatsapp: '0899999999',
        }),
      });
      assert.equal(dupRes.status, 409);
    } else {
      console.warn('[Test Note] Remote Supabase profiles table does not yet have `email` / `auth_user_id` / `password_hash` columns. Run server/schema.sql in Supabase SQL Editor.');
    }

    const userBRes = await fetch(`${baseUrl}/api/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Tester Beta',
        college: 'ITS',
        major: 'Sistem Informasi',
        description: 'Good at Calculus. Need teaching in Algorithms. Character: cheerful.',
        email: uniqueGmailB,
        whatsapp: '0822222222',
        instagram: '@beta.its',
      }),
    });
    assert.equal(userBRes.status, 201);
    const { profile: userB } = await userBRes.json();
    assert.equal(userB.whatsapp, '+62-822-2222-22');

    // 6. Edit profile endpoint (PATCH /api/profiles/:id)
    const editRes = await fetch(`${baseUrl}/api/profiles/${userA.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userA.id },
      body: JSON.stringify({
        name: 'Tester Alpha Edited',
        description: 'Fokus riset Machine Learning dan backend Go.',
        instagram: '@alpha.updated',
      }),
    });
    assert.equal(editRes.status, 200);
    const { profile: userAEdited } = await editRes.json();
    assert.equal(userAEdited.name, 'Tester Alpha Edited');
    assert.equal(userAEdited.description, 'Fokus riset Machine Learning dan backend Go.');
    assert.equal(userAEdited.instagram, '@alpha.updated');

    // Unauthorized edit by another user should fail
    const badEditRes = await fetch(`${baseUrl}/api/profiles/${userA.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userB.id },
      body: JSON.stringify({ name: 'Hijacked' }),
    });
    assert.equal(badEditRes.status, 403);

    // 7. Chat endpoints removed (should return 404)
    const chatAllRes = await fetch(`${baseUrl}/api/chat/all`);
    assert.equal(chatAllRes.status, 404);

    // 8. Friend request privacy gating (including email privacy)
    const listBefore = await fetch(`${baseUrl}/api/profiles`, {
      headers: { 'x-user-id': userB.id },
    });
    const beforeJson = await listBefore.json();
    const aBefore = beforeJson.profiles.find((p: { id: string }) => p.id === userA.id);
    assert.ok(aBefore);
    assert.equal(aBefore.whatsapp, undefined);
    assert.equal(aBefore.instagram, undefined);
    assert.equal(aBefore.email, undefined);
    if (hasEmailColumn) {
      assert.equal(aBefore.is_gmail_verified, true);
    }
    assert.equal(aBefore.friend_status, 'none');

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
    assert.equal(bAfter.whatsapp, '+62-822-2222-22');
    assert.equal(bAfter.instagram, '@beta.its');

    // 9. Delete Account removes profile from buddies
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
    assert.equal(
      afterDelJson.profiles.some((p: { id: string }) => p.id === userA.id || p.id === userB.id),
      false
    );

    // 10. Check events endpoint & scope filters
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
