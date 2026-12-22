// Errore con un messaggio per la persona e lo stato HTTP da restituire.
export class Errore extends Error { constructor(m, stato = 400) { super(m); this.stato = stato; } }
