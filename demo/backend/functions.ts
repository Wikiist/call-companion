// biome-ignore-all lint/suspicious/noExplicitAny: demo backend
export const authenticatedQuery = (def: any) => ({ __demo: "query", ...def });
export const authenticatedMutation = (def: any) => ({ __demo: "mutation", ...def });
export const authenticatedAction = (def: any) => ({ __demo: "action", ...def });
