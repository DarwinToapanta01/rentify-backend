export class ErrorPermanenteEvento extends Error {
  constructor(message, { cause } = {}) {
    super(message, { cause });
    this.name = 'ErrorPermanenteEvento';
  }
}

export class ErrorTransitorioEvento extends Error {
  constructor(message, { cause } = {}) {
    super(message, { cause });
    this.name = 'ErrorTransitorioEvento';
  }
}
