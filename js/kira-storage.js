/* KIRA TOP UP — acesso seguro ao armazenamento local */
(function () {
  'use strict';
  var memory = {};
  var pendingWrites = {};
  function getStorage() {
    try {
      var storage = window.localStorage;
      var probe = '__kira_storage_probe__';
      storage.setItem(probe, '1');
      storage.removeItem(probe);
      return storage;
    } catch (e) {
      return null;
    }
  }
  function read(key, fallback) {
    if (Object.prototype.hasOwnProperty.call(pendingWrites, key)) {
      return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : fallback;
    }
    var storage = getStorage();
    if (!storage) return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : fallback;
    try {
      var value = storage.getItem(key);
      return value === null ? fallback : JSON.parse(value);
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    memory[key] = value;
    pendingWrites[key] = true;
    var storage = getStorage();
    if (!storage) return false;
    try {
      storage.setItem(key, JSON.stringify(value));
      delete pendingWrites[key];
      return true;
    } catch (e) {
      return false;
    }
  }
  function remove(key) {
    delete memory[key];
    var storage = getStorage();
    if (!storage) return false;
    try {
      storage.removeItem(key);
      delete pendingWrites[key];
      return true;
    } catch (e) {
      return false;
    }
  }
  window.KiraStorage = Object.freeze({
    read: read,
    write: write,
    remove: remove,
    getArray: function (key) {
      var value = read(key, []);
      return Array.isArray(value) ? value : [];
    }
  });
})();
