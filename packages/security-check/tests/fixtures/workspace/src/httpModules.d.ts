declare module "axios" {
  const axios: {
    get: (url: string) => Promise<unknown>;
    create: (options: object) => { get: (url: string) => Promise<unknown> };
  };
  export default axios;
}

declare module "got" {
  const got: (url: string) => Promise<unknown>;
  export { got };
  export default got;
}
