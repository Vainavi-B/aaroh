import { randomInt } from "node:crypto";

const INVITE_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const INVITE_CODE_LENGTH = 8;

export function generateInviteCode(): string {
  let inviteCode = "";

  for (let index = 0; index < INVITE_CODE_LENGTH; index += 1) {
    inviteCode += INVITE_CODE_ALPHABET.charAt(
      randomInt(INVITE_CODE_ALPHABET.length),
    );
  }

  return inviteCode;
}
