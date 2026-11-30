import type { MediaApi } from "../../src/shared/mediaApi";
import type {
  VeEditedField,
  VeMediaApiAnswer,
  VeMediaOptionsRequest,
} from "../../src/shared/protocol";

export const UNREACHABLE = "unreachable";

export type MediaApiReply = VeMediaApiAnswer | typeof UNREACHABLE;

export type AskedOfTheMediaApi =
  | { list: VeMediaOptionsRequest }
  | { upload: { field: VeEditedField; collection: string; file: File } };

export type MediaApiInMemory = MediaApi & {
  asked: AskedOfTheMediaApi[];
  listsWith(reply: MediaApiReply): void;
  uploadsWith(reply: MediaApiReply): void;
};

const NOTHING_LISTED: VeMediaApiAnswer = {
  answer: { collection: null, documents: [], hasNextPage: false },
  ok: true,
};

const replied = (reply: MediaApiReply): Promise<VeMediaApiAnswer> =>
  reply === UNREACHABLE ? Promise.reject(new Error("offline")) : Promise.resolve(reply);

export const mediaApiInMemory = (): MediaApiInMemory => {
  const asked: AskedOfTheMediaApi[] = [];
  let listing: MediaApiReply = NOTHING_LISTED;
  let uploading: MediaApiReply = UNREACHABLE;
  return {
    asked,
    list(request) {
      asked.push({ list: request });
      return replied(listing);
    },
    listsWith(reply) {
      listing = reply;
    },
    upload(field, collection, file) {
      asked.push({ upload: { collection, field, file } });
      return replied(uploading);
    },
    uploadsWith(reply) {
      uploading = reply;
    },
  };
};
