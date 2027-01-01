/* noop EIP-1193-shaped stub — Safari/extensions sometimes touch window.ethereum without checks */
(function () {
  try {
    if (typeof window === "undefined") return;
    if (window.ethereum) return;
    var n = {
      selectedAddress: null,
      chainId: null,
      isMetaMask: false,
      providers: [],
      request: function () {
        return Promise.reject(new Error("No Ethereum provider"));
      },
      on: function () {},
      removeListener: function () {},
      removeAllListeners: function () {},
    };
    Object.defineProperty(window, "ethereum", {
      value: n,
      writable: true,
      configurable: true,
    });
  } catch {}
})();
/* /app document scroll positions for browser back */
(function () {
  if (typeof window === "undefined") return;
  var KEY = "streamly:scroll-map:v1";
  function onApp() {
    return location.pathname.startsWith("/app");
  }
  function pathKey() {
    return location.pathname + location.search;
  }
  function readMap() {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) || "{}");
    } catch (e) {
      return {};
    }
  }
  function writeMap(map) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(map));
    } catch (e) {}
  }
  function save() {
    if (!onApp()) return;
    var map = readMap();
    var key = pathKey();
    map[key] = Math.max(map[key] ?? 0, scrollY);
    writeMap(map);
  }
  function restore() {
    if (!onApp()) return;
    var map = readMap();
    var y = map[pathKey()];
    if (typeof y !== "number" || y <= 0) return;
    var tries = 0;
    (function tick() {
      window.scrollTo(0, y);
      tries += 1;
      if (
        tries < 24 &&
        document.documentElement.scrollHeight < y + innerHeight * 0.6
      ) {
        setTimeout(tick, 100);
      }
    })();
  }
  var scrollT = null;
  window.addEventListener(
    "scroll",
    function () {
      if (scrollT) return;
      scrollT = setTimeout(function () {
        scrollT = null;
        save();
      }, 120);
    },
    { passive: true }
  );
  document.addEventListener(
    "click",
    function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var a = t.closest('a[href^="/"]');
      if (a && !a.hasAttribute("download") && !a.getAttribute("target")) save();
    },
    true
  );
  window.addEventListener("pagehide", save);
  window.addEventListener("popstate", function () {
    setTimeout(restore, 80);
  });
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) setTimeout(restore, 80);
  });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
})();
