// What the people of the missions look like. Everybody else is in life/cast.ts.
import type { PersonLook } from '../engine/people';

const S = [0xd9a77c, 0xc8946a, 0xb9835a, 0xe0b48c];
export const MISSION_LOOKS: Record<string, PersonLook> = {
  botir: { shirt: 0x4a5a3a, pants: 0x2f3326, skin: S[2], hair: 0xc9c7c0, outfit: 'jacket', age: 'elder', beard: 'moustache', beardColor: 0xd8d8d4, real: { years: 69, face: 16, wear: 'jacket', cut: 'receding', gear: ['cap'], gearColor: 0x4a5a3a, smile: 1.35 } },
  zokir: { shirt: 0x15161a, pants: 0x15161a, skin: S[1], hair: 0x0f0d0c, outfit: 'suit', build: 'heavy', beard: 'moustache', beardColor: 0x0f0d0c, real: { years: 39, face: 19, wear: 'suit', cut: 'side', gear: ['glasses'], smile: 0.5 } },
  laylo: { shirt: 0xe52a2f, pants: 0x22252b, skin: S[3], hair: 0x241a14, female: true, outfit: 'tshirt', real: { years: 25, face: 7, wear: 'blouse', cut: 'long', smile: 1.3 } },
  jasur: { shirt: 0xe2641c, pants: 0x1b1d22, skin: S[1], hair: 0x17120f, outfit: 'jacket', build: 'slim', real: { years: 24, face: 3, wear: 'hoodie', cut: 'wavy', gear: ['cap'], gearColor: 0xe2641c, smile: 1.4 } },
  nosir: { shirt: 0x6a2f7a, pants: 0x26202c, skin: S[1], hair: 0x17120f, outfit: 'suit', build: 'heavy', beard: 'short', real: { years: 44, face: 9, wear: 'suit', cut: 'side', smile: 1.5 } },
  paxta: { shirt: 0x8f3c3c, pants: 0x20232a, skin: S[2], hair: 0x17120f, outfit: 'tshirt', build: 'heavy', height: 1.98, real: { years: 30, face: 17, wear: 'polo', cut: 'bald', muscles: 1, smile: 0.4 } },
  prof: { shirt: 0x6b6f58, pants: 0x3a3d36, skin: S[3], hair: 0x3a332c, outfit: 'suit', build: 'slim', height: 1.66, real: { years: 41, face: 14, wear: 'suit', cut: 'side', gear: ['glasses'], smile: 1.1 } },
  ogri: { shirt: 0x3a3f46, pants: 0x2b2f36, skin: S[2], hair: 0x17120f, outfit: 'tshirt', build: 'slim', real: { years: 23, face: 11, wear: 'hoodie', cut: 'crop', gear: ['cap'], gearColor: 0x20242b, smile: 0.8 } },
  farhod: { shirt: 0x3c6fae, pants: 0x2b3038, skin: S[2], hair: 0x3a3430, outfit: 'shirt', build: 'heavy', beard: 'moustache', real: { years: 50, face: 13, wear: 'shirt', cut: 'receding', smile: 1.4 } },
  zulfiya: { shirt: 0x7a3f8c, pants: 0x5a2f6a, skin: S[0], hair: 0xb9b6b0, female: true, outfit: 'atlas', build: 'heavy', hat: 'scarf', age: 'elder', real: { years: 71, face: 22, wear: 'atlas', cut: 'scarf', smile: 1.3 } },
  onasi: { shirt: 0x2f7a6a, pants: 0x24564c, skin: S[3], hair: 0xc9c7c0, female: true, outfit: 'dress', build: 'heavy', hat: 'scarf', age: 'elder', real: { years: 70, face: 15, wear: 'dress', cut: 'scarf', smile: 1.4 } },
  doktor: { shirt: 0xf4f6f6, pants: 0x9fc0c4, skin: S[1], hair: 0x5a544c, outfit: 'shirt', real: { years: 55, face: 21, wear: 'shirt', cut: 'side', gear: ['glasses'], smile: 1 } },
};
