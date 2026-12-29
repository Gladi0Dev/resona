import os from 'node:os';
import type { MotorKomut, MotorOlay } from '../ortak/sozlesme.ts';
import { efektleriAc } from './efekt.ts';
import { Motor } from './motor.ts';

const kapi = process.parentPort;
try { os.setPriority(os.constants.priority.PRIORITY_HIGH); } catch { }
const { e, bilgi } = efektleriAc(process.argv[2]);
const motor = new Motor(o => kapi.postMessage(o), e);
kapi.on('message', e => motor.komut(e.data as MotorKomut));
kapi.postMessage({ t: 'hazir', efektler: bilgi } satisfies MotorOlay);
