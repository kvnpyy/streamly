/* noop EIP-1193-shaped stub — Safari/extensions sometimes touch window.ethereum without checks */
(function () {
  try {
    if (typeof window === "undefined") return;

    function noop() {}
    function rejectRequest() {
      return Promise.reject(new Error("No Ethereum provider"));
    }

    function ensureMethod(provider, name, fn) {
      try {
        if (typeof provider[name] === "function") return;
        provider[name] = fn;
      } catch {
        try {
          Object.defineProperty(provider, name, {
            value: fn,
            writable: true,
            configurable: true,
          });
        } catch {}
      }
    }

    /** Wallet snippets call EventEmitter methods; missing ones throw even with ?.. */
    function ensureEmitterMethods(provider) {
      if (!provider || typeof provider !== "object") return;
      ensureMethod(provider, "on", noop);
      ensureMethod(provider, "once", noop);
      ensureMethod(provider, "off", noop);
      ensureMethod(provider, "emit", noop);
      ensureMethod(provider, "removeListener", noop);
      ensureMethod(provider, "removeAllListeners", noop);
      ensureMethod(provider, "addListener", provider.on || noop);
      if (typeof provider.request !== "function") {
        ensureMethod(provider, "request", rejectRequest);
      }
    }

    if (window.ethereum) {
      ensureEmitterMethods(window.ethereum);
      return;
    }

    var n = {
      selectedAddress: null,
      chainId: null,
      isMetaMask: false,
      providers: [],
      request: rejectRequest,
      on: noop,
      once: noop,
      off: noop,
      emit: noop,
      removeListener: noop,
      removeAllListeners: noop,
      addListener: noop,
    };
    Object.defineProperty(window, "ethereum", {
      value: n,
      writable: true,
      configurable: true,
    });
  } catch {}
})();
