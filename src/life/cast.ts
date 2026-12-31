// Everybody with a name and a face: the four of the shared room, the people of Fargo, and those one meets.
import { COURIER_FARGO_LOOK, POLICE_LOOK, type PersonLook } from '../engine/people';

const SKIN = [0xe3b48c, 0xd6a57e, 0xcb986f, 0xeac4a2];
export const LOOKS: Record<string, PersonLook> = {
  // the shared room
  bek: { shirt: 0x3f7d55, pants: 0x2b3038, skin: SKIN[1], hair: 0x17120f, outfit: 'tshirt', real: { years: 22, face: 5, wear: 'polo', cut: 'crop' } },
  doston: { shirt: 0xc8873a, pants: 0x4a4f58, skin: SKIN[0], hair: 0x1c1512, outfit: 'tshirt', build: 'heavy', real: { years: 23, face: 8, wear: 'polo', cut: 'wavy', smile: 1.35 } },
  otash: { shirt: 0xe7e2d6, pants: 0x3a4a63, skin: SKIN[2], hair: 0x17120f, outfit: 'shirt', beard: 'short', real: { years: 21, face: 11, wear: 'shirt', cut: 'short' } },
  ilhom: { shirt: 0x7f8fb0, pants: 0x3b3f46, skin: SKIN[3], hair: 0x2a1c12, outfit: 'tshirt', real: { years: 21, face: 14, wear: 'polo', cut: 'side', gear: ['glasses'] } },
  // before Fargo: a T-shirt that has seen better days
  student: { shirt: 0x8a8f98, pants: 0x3d434d, skin: SKIN[1], hair: 0x17120f, outfit: 'tshirt', real: { years: 23, face: 2, wear: 'polo', cut: 'short' } },
  /** the film before the story: whom he owes, whom he works for, and whom he nearly ran over */
  qodir: { shirt: 0x2a2320, pants: 0x1c1d21, skin: SKIN[2], hair: 0x17120f, outfit: 'jacket', build: 'heavy', height: 1.84, beard: 'moustache', real: { years: 45, face: 13, wear: 'jacket', cut: 'crop', smile: 0.2 } },
  boshliq: { shirt: 0x5c5f63, pants: 0x4b4e52, skin: SKIN[3], hair: 0x6b655c, outfit: 'suit', build: 'heavy', real: { years: 56, face: 21, wear: 'suit', cut: 'receding', gear: ['glasses'], smile: 1.3 } },
  kuryer: { ...COURIER_FARGO_LOOK, skin: SKIN[2], hair: 0x1c1512, beard: 'short', real: { years: 38, face: 4, smile: 1.25 } },
  /** the one who made it, and what the player will wear when he has */
  boy: { shirt: 0x20242c, pants: 0x20242c, skin: SKIN[0], hair: 0x221a15, outfit: 'suit', real: { years: 42, face: 9, wear: 'suit', cut: 'side', gear: ['glasses'], smile: 1.2 } },
  /** the same young man in his first own shop */
  shopkeeper: { shirt: 0xf07c22, pants: 0x2b2f36, skin: SKIN[1], hair: 0x17120f, outfit: 'tshirt', real: { years: 27, face: 2, wear: 'polo', cut: 'short' } },
  rich: { shirt: 0x26304a, pants: 0x26304a, skin: SKIN[1], hair: 0x17120f, outfit: 'suit', real: { years: 30, face: 2, wear: 'suit', cut: 'side' } },
  // Fargo
  azamat: { shirt: 0x3a4152, pants: 0x3a4152, skin: SKIN[1], hair: 0x2a2624, outfit: 'suit', beard: 'moustache', real: { years: 47, face: 12, wear: 'suit', cut: 'receding', smile: 1.1 } },
  sodiq: { shirt: 0x1d1f24, pants: 0x2b3038, skin: SKIN[2], hair: 0x1c1512, outfit: 'tshirt', height: 1.86, beard: 'full', beardColor: 0x1c1512, real: { years: 33, face: 17, wear: 'polo', cut: 'ponytail', beardLong: 1.9, muscles: 1, smile: 0.7 } },
  ramil: { shirt: 0xe52a2f, pants: 0x2b3038, skin: SKIN[3], hair: 0x3a281a, outfit: 'tshirt', real: { years: 29, face: 20, wear: 'polo', cut: 'wavy', smile: 1.3 } },
  shukurillo: { shirt: 0xd11f26, pants: 0x23262b, skin: SKIN[0], hair: 0x17120f, outfit: 'tshirt', build: 'slim', real: { years: 22, face: 3, wear: 'hoodie', cut: 'wavy', gear: ['glasses'] } },
  // the police station, and whoever mends a car by the road
  kapitan: { ...POLICE_LOOK, hat: 'none', hair: 0x4a4640, build: 'heavy', real: { years: 52, face: 18, wear: 'ypxs', cut: 'receding', smile: 1.2 } },
  mirshab: { ...POLICE_LOOK, beard: undefined, hat: 'none', real: { years: 26, face: 5, wear: 'ypxs', cut: 'crop', smile: 1.3 } },
  ypx: { ...POLICE_LOOK, real: { years: 38, wear: 'ypxs', gear: ['ypxcap'] } },
  usta: { shirt: 0x2c4a7c, pants: 0x2a3140, skin: SKIN[2], hair: 0x3a3430, outfit: 'shirt', beard: 'moustache', real: { years: 51, face: 13, wear: 'shirt', cut: 'crop', gear: ['cap'], smile: 1.35 } },
  // where money goes
  egasi: { shirt: 0x7a5a8c, pants: 0x3a3340, skin: SKIN[0], hair: 0x4a2f1c, female: true, outfit: 'dress', build: 'heavy', real: { years: 54, face: 15, wear: 'dress', cut: 'wavy' } },
  bank: { shirt: 0x1f6b5d, pants: 0x20242c, skin: SKIN[3], hair: 0x241a14, female: true, outfit: 'suit', real: { years: 29, face: 7, wear: 'suit', cut: 'bob', smile: 1.2 } },
  talaba: { shirt: 0x7fa3c4, pants: 0x3d434d, skin: SKIN[2], hair: 0x17120f, outfit: 'tshirt', build: 'slim', real: { years: 20, face: 13, wear: 'polo', cut: 'crop' } },
  // a wedding in the morning: the host, the neighbour at the table, the boy who parks cars and carries dishes
  mezbon: { shirt: 0xf2efe6, pants: 0x23262b, skin: SKIN[1], hair: 0x6b655c, outfit: 'chopon', pattern: 0, hat: 'doppi', build: 'heavy', beard: 'moustache', beardColor: 0x4a4640, real: { years: 58, face: 12, wear: 'chapan', cut: 'short', gear: ['doppi'], smile: 1.35 } },
  mehmon: { shirt: 0x7a9cc4, pants: 0x2b3038, skin: SKIN[2], hair: 0x1c1512, outfit: 'shirt', build: 'heavy', beard: 'moustache', real: { years: 41, face: 9, wear: 'shirt', cut: 'crop', smile: 1.45 } },
  xizmatchi: { shirt: 0xf6f5f0, pants: 0x1b1c1f, skin: SKIN[0], hair: 0x17120f, outfit: 'shirt', build: 'slim', real: { years: 19, face: 5, wear: 'shirt', cut: 'short', smile: 1.2 } },
  // the teahouse
  oshpaz: { shirt: 0xf3f1ea, pants: 0x3a3d42, skin: SKIN[2], hair: 0x2a2624, outfit: 'shirt', build: 'heavy', beard: 'moustache', real: { years: 48, face: 18, wear: 'shirt', cut: 'short', gear: ['doppi'], smile: 1.1 } },
  pm1: { shirt: 0x3a6b4a, pants: 0x23262b, skin: SKIN[1], hair: 0x17120f, outfit: 'shirt', real: { years: 33, face: 1, wear: 'shirt', cut: 'short' } },
  pm2: { shirt: 0x9c4438, pants: 0x3a3f4a, skin: SKIN[2], hair: 0x17120f, outfit: 'jacket', beard: 'short', real: { years: 38, face: 6, wear: 'jacket', cut: 'side' } },
  pf1: { shirt: 0xe7b9c2, pants: 0x4a5a78, skin: SKIN[3], hair: 0x241a14, female: true, outfit: 'dress', real: { years: 34, face: 4, wear: 'blouse', cut: 'wavy' } },
  pf2: { shirt: 0xb23a48, pants: 0x8a2f5c, skin: SKIN[0], hair: 0x2b1d12, female: true, outfit: 'atlas', real: { years: 41, face: 10, wear: 'atlas', cut: 'scarf' } },
  ota: { shirt: 0xe9e6dc, pants: 0x3a3f4a, skin: SKIN[2], hair: 0xd8d8d4, outfit: 'chopon', age: 'elder', beard: 'full', beardColor: 0xe2e2de, hat: 'doppi', real: { years: 74, face: 16, wear: 'chapan', gear: ['doppi'], cut: 'short', beardLong: 1.2 } },
  aka: { shirt: 0xf2f2ee, pants: 0x1f2a44, skin: SKIN[1], hair: 0x1c1512, outfit: 'suit', build: 'heavy', beard: 'moustache', real: { years: 46, face: 19, wear: 'suit', cut: 'side' } },
  qiz: { shirt: 0xf2e2b0, pants: 0x2c3a52, skin: SKIN[3], hair: 0x1c1512, female: true, real: { years: 20, face: 2, wear: 'blouse', cut: 'long', gear: ['glasses'] } },
  xola: { shirt: 0xb23a48, pants: 0x8a2f5c, skin: SKIN[0], hair: 0x2b1d12, female: true, outfit: 'atlas', build: 'heavy', hat: 'scarf', real: { years: 58, face: 21, wear: 'atlas', cut: 'scarf' } },
  // the evening of a wedding
  kelin: { shirt: 0xfffdf8, pants: 0xfffdf8, skin: SKIN[3], hair: 0x241a14, female: true, outfit: 'dress', build: 'slim', real: { years: 23, face: 7, wear: 'dress', cut: 'bun', smile: 1.15 } },
  kuyov: { shirt: 0x17181d, pants: 0x17181d, skin: SKIN[1], hair: 0x17120f, outfit: 'suit', build: 'slim', real: { years: 26, face: 3, wear: 'suit', cut: 'side', smile: 1.2 } },
  hofiz: { shirt: 0x4a1f5e, pants: 0x1b1c1f, skin: SKIN[2], hair: 0x17120f, outfit: 'suit', beard: 'short', real: { years: 35, face: 16, wear: 'suit', cut: 'wavy', smile: 1.35 } },
  // six who are famous in this game only (courier/stars.ts)
  shaxmat: { shirt: 0x5a2430, pants: 0x26282e, skin: SKIN[3], hair: 0x3a332c, outfit: 'suit', build: 'slim', beard: 'moustache', beardColor: 0x3a332c, real: { years: 44, face: 14, wear: 'suit', cut: 'receding', gear: ['glasses'], smile: 0.6 } },
  polvon: { shirt: 0x8f3c5a, pants: 0x2b2d33, skin: SKIN[2], hair: 0x5a544c, outfit: 'shirt', build: 'heavy', height: 1.88, beard: 'short', beardColor: 0x8a857c, real: { years: 52, face: 17, wear: 'shirt', cut: 'bald', muscles: 1, smile: 1.25 } },
  xonanda: { shirt: 0x5a2f8a, pants: 0x5a2f8a, skin: SKIN[0], hair: 0xb9b6b0, female: true, outfit: 'dress', real: { years: 58, face: 15, wear: 'dress', cut: 'bob', gear: ['glasses'], smile: 1.3 } },
  sabohat: { shirt: 0xc8553a, pants: 0x3a3340, skin: SKIN[1], hair: 0x2b1d12, female: true, outfit: 'dress', build: 'heavy', height: 1.76, real: { years: 38, face: 10, wear: 'blouse', cut: 'braids', muscles: 0.7, smile: 1.35 } },
  futbol: { shirt: 0x2f9e5a, pants: 0x16181c, skin: SKIN[2], hair: 0x17120f, outfit: 'tshirt', height: 1.95, beard: 'full', beardColor: 0x17120f, real: { years: 36, face: 13, wear: 'polo', cut: 'receding', muscles: 0.45, smile: 1.1 } },
  bloger: { shirt: 0xf3c23a, pants: 0x3a5f8a, skin: SKIN[3], hair: 0x7a2c48, female: true, outfit: 'tshirt', real: { years: 24, face: 6, wear: 'blouse', cut: 'bob', smile: 1.4 } },
  opa: { shirt: 0x2f6f73, pants: 0x2f6f73, skin: SKIN[1], hair: 0x2b1d12, female: true, outfit: 'dress', build: 'heavy', hat: 'scarf', real: { years: 55, face: 22, wear: 'dress', cut: 'scarf' } },
};
