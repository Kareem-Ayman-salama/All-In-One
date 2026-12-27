// Each login owns a separate generation. Late responses cannot switch identities.
export function createSessionRefresh(rotate, accept, expire) {
  let current = { rotation: 0, pending: null };

  return {
    snapshot: () => ({ session: current, rotation: current.rotation }),
    isCurrent: snapshot => snapshot.session === current,
    reset() {
      current = { rotation: 0, pending: null };
    },
    async retry({ session, rotation }) {
      if (session !== current) return false;
      if (rotation !== session.rotation) return true;
      if (!session.pending) {
        session.pending = Promise.resolve().then(() => session === current ? rotate() : null).then(data => {
          if (session !== current) return false;
          if (!data?.accessToken) throw new Error("Session expired");
          accept(data);
          session.rotation += 1;
          return true;
        }).catch(() => {
          if (session === current) {
            current = { rotation: 0, pending: null };
            expire();
          }
          return false;
        }).finally(() => {
          session.pending = null;
        });
      }
      return await session.pending && session === current;
    }
  };
}
