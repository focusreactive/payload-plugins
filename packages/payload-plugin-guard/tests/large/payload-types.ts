export interface Config {
  auth: { users: UserAuthOperations };
  blocks: {};
  collections: {
    users: User;
    'collection-0': Collection0;
    'collection-1': Collection1;
    'collection-2': Collection2;
    'collection-3': Collection3;
    'collection-4': Collection4;
    'collection-5': Collection5;
    'collection-6': Collection6;
    'collection-7': Collection7;
    'collection-8': Collection8;
    'collection-9': Collection9;
    'collection-10': Collection10;
    'collection-11': Collection11;
    'collection-12': Collection12;
    'collection-13': Collection13;
    'collection-14': Collection14;
    'collection-15': Collection15;
    'collection-16': Collection16;
    'collection-17': Collection17;
    'collection-18': Collection18;
    'collection-19': Collection19;
    'collection-20': Collection20;
    'collection-21': Collection21;
    'collection-22': Collection22;
    'collection-23': Collection23;
    'collection-24': Collection24;
    'collection-25': Collection25;
    'collection-26': Collection26;
    'collection-27': Collection27;
    'collection-28': Collection28;
    'collection-29': Collection29;
  };
  collectionsJoins: {};
  collectionsSelect: {
    users: UsersSelect<false> | UsersSelect<true>;
    'collection-0': Collection0Select<false> | Collection0Select<true>;
    'collection-1': Collection1Select<false> | Collection1Select<true>;
    'collection-2': Collection2Select<false> | Collection2Select<true>;
    'collection-3': Collection3Select<false> | Collection3Select<true>;
    'collection-4': Collection4Select<false> | Collection4Select<true>;
    'collection-5': Collection5Select<false> | Collection5Select<true>;
    'collection-6': Collection6Select<false> | Collection6Select<true>;
    'collection-7': Collection7Select<false> | Collection7Select<true>;
    'collection-8': Collection8Select<false> | Collection8Select<true>;
    'collection-9': Collection9Select<false> | Collection9Select<true>;
    'collection-10': Collection10Select<false> | Collection10Select<true>;
    'collection-11': Collection11Select<false> | Collection11Select<true>;
    'collection-12': Collection12Select<false> | Collection12Select<true>;
    'collection-13': Collection13Select<false> | Collection13Select<true>;
    'collection-14': Collection14Select<false> | Collection14Select<true>;
    'collection-15': Collection15Select<false> | Collection15Select<true>;
    'collection-16': Collection16Select<false> | Collection16Select<true>;
    'collection-17': Collection17Select<false> | Collection17Select<true>;
    'collection-18': Collection18Select<false> | Collection18Select<true>;
    'collection-19': Collection19Select<false> | Collection19Select<true>;
    'collection-20': Collection20Select<false> | Collection20Select<true>;
    'collection-21': Collection21Select<false> | Collection21Select<true>;
    'collection-22': Collection22Select<false> | Collection22Select<true>;
    'collection-23': Collection23Select<false> | Collection23Select<true>;
    'collection-24': Collection24Select<false> | Collection24Select<true>;
    'collection-25': Collection25Select<false> | Collection25Select<true>;
    'collection-26': Collection26Select<false> | Collection26Select<true>;
    'collection-27': Collection27Select<false> | Collection27Select<true>;
    'collection-28': Collection28Select<false> | Collection28Select<true>;
    'collection-29': Collection29Select<false> | Collection29Select<true>;
  };
  db: { defaultIDType: number };
  fallbackLocale: ('false' | 'none' | 'null') | false | null | ('en' | 'es') | ('en' | 'es')[];
  globals: { settings: Setting };
  globalsSelect: { settings: SettingsSelect<false> | SettingsSelect<true> };
  locale: 'en' | 'es';
  user: User;
  jobs: { tasks: unknown; workflows: unknown };
}
export interface UserAuthOperations {
  forgotPassword: { email: string; password: string };
  login: { email: string; password: string };
  registerFirstUser: { email: string; password: string };
  unlock: { email: string; password: string };
}
export interface User {
  id: number;
  name?: string | null;
  role: 'admin' | 'editor';
  updatedAt: string;
  createdAt: string;
  email: string;
  sessions?: { id: string; createdAt?: string | null; expiresAt: string }[] | null;
  password?: string | null;
  collection: 'users';
}
export interface UsersSelect<T extends boolean = true> {
  name?: T;
  role?: T;
  updatedAt?: T;
  createdAt?: T;
  email?: T;
  sessions?: T | { id?: T; createdAt?: T; expiresAt?: T };
}
export interface Setting {
  id: number;
  siteName?: string | null;
  updatedAt?: string | null;
  createdAt?: string | null;
}
export interface SettingsSelect<T extends boolean = true> {
  siteName?: T;
  updatedAt?: T;
  createdAt?: T;
  globalType?: T;
}
export interface Collection0 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection1;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection0Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection1 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection2;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection1Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection2 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection3;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection2Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection3 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection4;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection3Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection4 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection5;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection4Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection5 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection6;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection5Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection6 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection7;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection6Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection7 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection8;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection7Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection8 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection9;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection8Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection9 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection10;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection9Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection10 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection11;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection10Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection11 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection12;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection11Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection12 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection13;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection12Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection13 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection14;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection13Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection14 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection15;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection14Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection15 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection16;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection15Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection16 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection17;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection16Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection17 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection18;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection17Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection18 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection19;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection18Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection19 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection20;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection19Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection20 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection21;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection20Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection21 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection22;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection21Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection22 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection23;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection22Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection23 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection24;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection23Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection24 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection25;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection24Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection25 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection26;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection25Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection26 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection27;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection26Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection27 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection28;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection27Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection28 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection29;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection28Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
export interface Collection29 {
  id: number;
  title: string;
  slug?: string | null;
  related?: (number | null) | Collection0;
  meta?: { title?: string | null; description?: string | null; image?: (number | null) | User };
  items?: { label?: string | null; value?: number | null; id?: string | null }[] | null;
  layout?:
    | (
        | { heading?: string | null; id?: string | null; blockName?: string | null; blockType: 'hero' }
        | { body?: string | null; id?: string | null; blockName?: string | null; blockType: 'text' }
      )[]
    | null;
  updatedAt: string;
  createdAt: string;
  _status?: ('draft' | 'published') | null;
}
export interface Collection29Select<T extends boolean = true> {
  title?: T;
  slug?: T;
  related?: T;
  meta?: T | { title?: T; description?: T; image?: T };
  items?: T | { label?: T; value?: T; id?: T };
  layout?:
    | T
    | {
        hero?: T | { heading?: T; id?: T; blockName?: T };
        text?: T | { body?: T; id?: T; blockName?: T };
      };
  updatedAt?: T;
  createdAt?: T;
  _status?: T;
}
declare module 'payload' {
  export interface GeneratedTypes extends Config {}
}
