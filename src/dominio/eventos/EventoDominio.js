export class EventoDominio {
  constructor(nombre, datos, ocurridoEn = new Date()) {
    this.nombre = nombre;
    this.datos = Object.freeze({ ...datos });
    this.ocurridoEn = ocurridoEn;
    Object.freeze(this);
  }
}
