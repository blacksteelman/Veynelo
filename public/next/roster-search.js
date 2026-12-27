export function normalizeQuery(value) {
  return String(value??'').normalize('NFKC').toLocaleLowerCase('ru-RU').replaceAll('ё','е').trim();
}
export function visibleRecords(people,filter,term){
  return people.filter(person=>{
    if(filter!=='all'&&person.status==='offline')return false;
    if(!term)return true;
    return [person.name,person.room?.title,person.activity?.enabled?person.activity.name:''].some(value=>normalizeQuery(value).includes(term));
  });
}
