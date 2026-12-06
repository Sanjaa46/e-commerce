"use client";

/**
 * «Бөглөх» beside a test card: fills the card form (a future expiry, CVC 123) so a
 * tester only has to press «Төлөх». Without JavaScript the numbers are there to copy.
 */
export function TestCardFill({ number, shown, text }: { number: string; shown: string; text: string }) {
  function onClick() {
    const set = (id: string, value: string) => {
      const input = document.getElementById(id) as HTMLInputElement | null;
      if (input) input.value = value;
    };
    const year = (new Date().getFullYear() + 3) % 100;
    set("f-cardNumber", number);
    set("f-expiry", `12/${String(year).padStart(2, "0")}`);
    set("f-cvc", "123");
    document.querySelector<HTMLButtonElement>(".card-form button[type=submit]")?.focus();
  }
  return (
    <button type="button" className="btn btn-sm btn-quiet test-card-fill" onClick={onClick}>
      <span className="visually-hidden">{shown} </span>
      {text}
    </button>
  );
}
