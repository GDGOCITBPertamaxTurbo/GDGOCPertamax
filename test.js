"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_http_1 = __importDefault(require("node:http"));
const index_js_1 = require("./index.js");
async function runTests() {
    const server = node_http_1.default.createServer(index_js_1.app);
    await new Promise((resolve) => server.listen(0, resolve));
    const address = server.address();
    if (!address || typeof address === 'string')
        throw new Error('Failed to bind test server');
    const baseUrl = `http://127.0.0.1:${address.port}`;
    try {
        // 1. Check 5 colleges endpoint
        const campusRes = await fetch(`${baseUrl}/api/campuses`);
        strict_1.default.equal(campusRes.status, 200);
        const campusJson = await campusRes.json();
        strict_1.default.deepEqual(campusJson.colleges, [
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
        strict_1.default.equal(badCollegeRes.status, 400);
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
        strict_1.default.equal(badMajorRes.status, 400);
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
        strict_1.default.equal(userARes.status, 201);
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
        strict_1.default.equal(userBRes.status, 201);
        const { profile: userB } = await userBRes.json();
        // Before friend request: User A cannot see User B's contact
        const listBefore = await fetch(`${baseUrl}/api/profiles`, {
            headers: { 'x-user-id': userA.id },
        });
        const beforeJson = await listBefore.json();
        const bBefore = beforeJson.profiles.find((p) => p.id === userB.id);
        strict_1.default.ok(bBefore);
        strict_1.default.equal(bBefore.whatsapp, undefined);
        strict_1.default.equal(bBefore.instagram, undefined);
        strict_1.default.equal(bBefore.friend_status, 'none');
        // Send friend request A -> B
        const reqRes = await fetch(`${baseUrl}/api/friend-requests`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user-id': userA.id },
            body: JSON.stringify({ receiver_id: userB.id }),
        });
        strict_1.default.equal(reqRes.status, 201);
        const { request: friendReq } = await reqRes.json();
        // Accept friend request as User B
        const acceptRes = await fetch(`${baseUrl}/api/friend-requests/${friendReq.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', 'x-user-id': userB.id },
            body: JSON.stringify({ status: 'accepted' }),
        });
        strict_1.default.equal(acceptRes.status, 200);
        // After acceptance: User A CAN see User B's contact!
        const listAfter = await fetch(`${baseUrl}/api/profiles`, {
            headers: { 'x-user-id': userA.id },
        });
        const afterJson = await listAfter.json();
        const bAfter = afterJson.profiles.find((p) => p.id === userB.id);
        strict_1.default.equal(bAfter.friend_status, 'accepted');
        strict_1.default.equal(bAfter.whatsapp, '+6282222222');
        strict_1.default.equal(bAfter.instagram, '@beta.its');
        // 5. Check events endpoint returns normalized Hackathons, Bootcamps, Scholarships
        const evRes = await fetch(`${baseUrl}/api/events`);
        strict_1.default.equal(evRes.status, 200);
        const evJson = await evRes.json();
        strict_1.default.ok(Array.isArray(evJson.events) && evJson.events.length >= 3);
        for (const ev of evJson.events) {
            strict_1.default.ok(['Hackathon', 'Bootcamp', 'Scholarship'].includes(ev.category));
            strict_1.default.ok(ev.registration_date);
            strict_1.default.ok(ev.price);
            strict_1.default.ok(['National', 'International', 'Regional'].includes(ev.scope));
            strict_1.default.ok(['Online', 'Offline'].includes(ev.mode));
            strict_1.default.ok(ev.location_detail);
            strict_1.default.ok(ev.source_url.startsWith('http'));
        }
        console.log('ALL BACKEND TESTS PASSED!');
    }
    finally {
        server.close();
    }
}
runTests().catch((err) => {
    console.error(err);
    process.exit(1);
});
