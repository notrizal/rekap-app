export function createAuthMiddleware(allowedUserId) {
  return async (ctx, next) => {
    if (!ctx.from || ctx.from.id !== allowedUserId) {
      return;
    }
    await next();
  };
}
