export class ErrorPermanenteEvento extends Error {
  constructor(message, { cause, codigo = message } = {}) {
    super(message, { cause });
    this.name = 'ErrorPermanenteEvento';
    this.codigo = codigo;
  }
}

export class ErrorTransitorioEvento extends Error {
  constructor(message, { cause, codigo = message } = {}) {
    super(message, { cause });
    this.name = 'ErrorTransitorioEvento';
    this.codigo = codigo;
  }
}
