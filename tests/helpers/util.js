import { hojeISO, isoParaDate } from '../../back-end/src/utils/dates.js';

export const diasAFrente = (n) => {
  const d = new Date(`${hojeISO()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const dataDaquiA = (n) => isoParaDate(diasAFrente(n));


export const erroDe = (p) => p.then(() => null, (e) => e);