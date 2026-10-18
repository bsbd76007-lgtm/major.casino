const LEGACY_PREFIX = 'frigat.';
const PREFIX = 'major.';
const SKIP = 'frigat.token';

export const STORAGE_MIGRATION_SCRIPT = `(function(){function m(s){try{var o=[];for(var i=0;i<s.length;i++){var k=s.key(i);if(k&&k.indexOf('${LEGACY_PREFIX}')===0&&k!=='${SKIP}')o.push(k);}o.forEach(function(k){var n='${PREFIX}'+k.slice(${LEGACY_PREFIX.length});if(s.getItem(n)===null)s.setItem(n,s.getItem(k));s.removeItem(k);});}catch(_){}}m(window.localStorage);m(window.sessionStorage);})();`;
