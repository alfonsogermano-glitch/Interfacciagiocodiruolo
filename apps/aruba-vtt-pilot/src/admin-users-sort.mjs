export const ADMIN_USER_ORDERS=Object.freeze([
 ['name-asc','Nome A-Z'],
 ['name-desc','Nome Z-A'],
 ['registered-asc','Data di iscrizione (crescente)'],
 ['registered-desc','Data di iscrizione (decrescente)'],
]);

export function sortAdminUsers(users,order='name-asc'){
 const byName=(a,b)=>a.displayName.localeCompare(b.displayName,'it',{sensitivity:'base'})||
  a.id.localeCompare(b.id);
 const byDate=(a,b)=>new Date(b.registeredAt).getTime()-new Date(a.registeredAt).getTime()||
  byName(a,b);
 const comparator=order==='name-desc'?(a,b)=>byName(b,a):
  order==='registered-asc'?(a,b)=>byDate(b,a):
  order==='registered-desc'?byDate:byName;
 return [...users].sort(comparator);
}
