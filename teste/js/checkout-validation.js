/* KIRA TOP UP — validação reutilizável do checkout */
(function () {
  'use strict';
  function normalizePhone(value) {
    return String(value == null ? '' : value)
      .replace(/\s/g, '')
      .replace(/^\+?258/, '');
  }
  function phoneOk(method, value) {
    var phone = normalizePhone(value);
    return (method === 'mpesa'
      ? /^8[45]\d{7}$/
      : method === 'emola'
        ? /^8[67]\d{7}$/
        : /(?!)/).test(phone);
  }
  function ffIdOk(value) {
    var id = String(value == null ? '' : value);
    return /^[0-9]{8,12}$/.test(id)
      && !/^([0-9])\1+$/.test(id)
      && '01234567890123456789'.indexOf(id) < 0
      && '98765432109876543210'.indexOf(id) < 0;
  }
  function idOk(game, playerId, zoneId) {
    if (!game) return false;
    var id = String(playerId == null ? '' : playerId);
    if (/^ff(-ass|-pass)?$/.test(game.id)) return ffIdOk(id);
    if (game.riot) return /^[^#\s][^#]{1,15}#[A-Za-z0-9]{3,5}$/.test(id);
    var zone = String(zoneId == null ? '' : zoneId);
    return id.length >= (game.card ? 9 : 5) && (!game.zone || zone.length >= 3);
  }
  window.KiraValidation = Object.freeze({
    normalizePhone: normalizePhone,
    phoneOk: phoneOk,
    ffIdOk: ffIdOk,
    idOk: idOk,
    initialPendingStatus: 1
  });
})();
