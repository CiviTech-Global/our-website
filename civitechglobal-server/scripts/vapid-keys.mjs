// Makes the key pair the server signs its web pushes with (VAPID). Run once per deployment.
import { createECDH } from 'node:crypto';

const pair = createECDH('prime256v1');
pair.generateKeys();
// Padded to its full 32 bytes: a key that begins with a zero comes out shorter.
const secret = Buffer.concat([Buffer.alloc(32), pair.getPrivateKey()]).subarray(-32);
console.log(`VAPID_PUBLIC_KEY="${pair.getPublicKey().toString('base64url')}"`);
console.log(`VAPID_PRIVATE_KEY="${secret.toString('base64url')}"`);
