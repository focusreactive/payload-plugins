const TIMESTAMP_BYTES = 4;

const RANDOM_BYTES = 8;

const HEX = 16;

const BYTE = 256;

const MS_IN_A_SECOND = 1000;

const hexOf = (bytes: readonly number[]): string =>
  bytes.map((byte) => byte.toString(HEX).padStart(2, "0")).join("");

export const newRowId = (now: number = Date.now()): string => {
  const seconds = Math.floor(now / MS_IN_A_SECOND);
  const timestamp = Array.from(
    { length: TIMESTAMP_BYTES },
    (_unused, position) => Math.floor(seconds / BYTE ** (TIMESTAMP_BYTES - 1 - position)) % BYTE
  );
  const random = [...crypto.getRandomValues(new Uint8Array(RANDOM_BYTES))];
  return hexOf([...timestamp, ...random]);
};
