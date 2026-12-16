export const esUuid = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export const esDinero = (value) => /^(0|[1-9]\d*)(\.\d{1,2})?$/.test(value);
export const periodoContratoValido = ({ inicio, fin }) => /^\d{4}-\d{2}-\d{2}$/.test(inicio) && /^\d{4}-\d{2}-\d{2}$/.test(fin) && fin > inicio;
