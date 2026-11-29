import { randomBytes } from "node:crypto";

/**
 * The payment simulator behind interface IF-2. No real money moves and the full card
 * number is never stored: only the last four digits go into the database.
 *
 * Published test card numbers choose the outcome:
 *   4242 4242 4242 4242  approved
 *   4000 0000 0000 0002  declined
 *   4000 0000 0000 0119  processing error
 * Any other number that passes the Luhn check is approved.
 */
export type CardInput = { name: string; number: string; expiry: string; cvc: string };
export type CardErrors = Partial<Record<"cardName" | "cardNumber" | "cardExpiry" | "cardCvc", string>>;
export type Authorization = { result: "APPROVED" | "DECLINED" | "ERROR"; reference: string; last4: string };

export const TEST_CARDS = { approved: "4242424242424242", declined: "4000000000000002", error: "4000000000000119" };

const digitsOnly = (value: string) => value.replace(/[\s-]/g, "");

function passesLuhn(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/** Checks the card fields before anything is sent to the simulator. */
export function checkCard(card: CardInput, today = new Date()): CardErrors {
  const errors: CardErrors = {};
  const number = digitsOnly(card.number);

  if (!card.name.trim()) errors.cardName = "Enter the name on the card.";
  if (!/^\d{13,19}$/.test(number) || !passesLuhn(number)) errors.cardNumber = "Enter a valid card number.";

  const expiry = /^(\d{2})\s*\/\s*(\d{2})$/.exec(card.expiry.trim());
  const month = expiry ? Number(expiry[1]) : 0;
  if (!expiry || month < 1 || month > 12) {
    errors.cardExpiry = "Enter the expiry date as MM/YY.";
  } else {
    const endOfMonth = new Date(2000 + Number(expiry[2]), month, 1);
    if (endOfMonth <= today) errors.cardExpiry = "This card has expired.";
  }

  if (!/^\d{3,4}$/.test(card.cvc.trim())) errors.cardCvc = "Enter the 3 or 4 digit security code.";
  return errors;
}

/** authorize(order number, amount, card) from IF-2. Call only after `checkCard` passes. */
export async function authorize(orderNumber: string, amount: string, card: CardInput): Promise<Authorization> {
  const number = digitsOnly(card.number);
  const result = number === TEST_CARDS.declined ? "DECLINED" : number === TEST_CARDS.error ? "ERROR" : "APPROVED";
  const reference = `SIM-${orderNumber}-${randomBytes(3).toString("hex").toUpperCase()}`;
  return { result, reference, last4: number.slice(-4) };
}

/**
 * The simulated Whish wallet, the second payment service behind IF-2. The customer gives
 * their Whish mobile number and the 6-digit approval code from the Whish app. Nothing is
 * charged and only the last four digits of the number are stored.
 *
 * Test approval codes choose the outcome:
 *   000000  declined (not enough balance)
 *   999999  processing error
 * Any other 6-digit code is approved.
 */
export type WhishInput = { phone: string; code: string };
export type WhishErrors = Partial<Record<"whishPhone" | "whishCode", string>>;

export const TEST_WHISH_CODES = { declined: "000000", error: "999999" };

/** Lebanese mobile numbers: 03, 70, 71, 76, 78, 79 or 81, then six digits, with or without +961. */
const LEBANESE_MOBILE = /^(?:\+?961|0)?(3\d{6}|7[016-9]\d{6}|81\d{6})$/;

export const whishDigits = (phone: string) => phone.replace(/[\s()-]/g, "");

export function checkWhish(whish: WhishInput): WhishErrors {
  const errors: WhishErrors = {};
  if (!LEBANESE_MOBILE.test(whishDigits(whish.phone))) {
    errors.whishPhone = "Enter the Lebanese mobile number of your Whish account, like 70 123 456.";
  }
  if (!/^\d{6}$/.test(whish.code.trim())) errors.whishCode = "Enter the 6-digit code from your Whish app.";
  return errors;
}

/** authorize(order number, amount, wallet) for Whish. Call only after `checkWhish` passes. */
export async function authorizeWhish(orderNumber: string, amount: string, whish: WhishInput): Promise<Authorization> {
  const code = whish.code.trim();
  const result =
    code === TEST_WHISH_CODES.declined ? "DECLINED" : code === TEST_WHISH_CODES.error ? "ERROR" : "APPROVED";
  const reference = `WSH-${orderNumber}-${randomBytes(3).toString("hex").toUpperCase()}`;
  return { result, reference, last4: whishDigits(whish.phone).slice(-4) };
}
