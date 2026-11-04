import 'dotenv/config';
import { crearAplicacion } from './app.js';

const puerto = Number(process.env.PORT ?? 3000);
crearAplicacion().listen(puerto, () => {
  console.info(`Rentify API iniciada en http://localhost:${puerto}/api/v1/salud`);
});
