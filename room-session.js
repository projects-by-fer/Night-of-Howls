(() => {
  const storageKey = "nightOfHowlsRoomCode";

  function setCode(code) {
    if (code) sessionStorage.setItem(storageKey, code);
  }

  function getCode() {
    const url = new URL(window.location.href);
    const codeFromUrl = url.searchParams.get("codigo");
    if (codeFromUrl) {
      setCode(codeFromUrl);
      url.searchParams.delete("codigo");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
    return codeFromUrl || sessionStorage.getItem(storageKey);
  }

  function clearCode() {
    sessionStorage.removeItem(storageKey);
  }

  window.NightRoomSession = Object.freeze({ getCode, setCode, clearCode });
})();
