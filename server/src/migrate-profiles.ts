// 預設僅統計。套用時以 transaction 重新讀取每份文件，不覆蓋同時進行的對局和好友操作。
import { FieldPath, getFirestore, type Query } from 'firebase-admin/firestore';
import { adminApp } from './firebase-admin.js';
import { ensureProfile } from './core/profile.js';
import { FirestoreStore } from './store/firestore.js';

async function* documents(query: Query) {
  const page = query.orderBy(FieldPath.documentId()).limit(200);
  let cursor = page;
  while (true) {
    const result = await cursor.get();
    yield* result.docs;
    if (result.size < 200) return;
    cursor = page.startAfter(result.docs[result.size - 1]);
  }
}

const app = adminApp();
const project = app.options.projectId;
const apply = process.argv.includes('--apply');
if (apply && (!project || process.argv[process.argv.indexOf('--apply') + 1] !== project)) {
  throw new Error('請在 --apply 後指定與 Firebase 憑證一致的專案 ID');
}
const db = getFirestore(app);
const store = new FirestoreStore(db);
let players = 0;
let social = 0;
console.log(project, apply ? '開始更新' : '預覽，不寫入資料');
for await (const doc of documents(db.collection('players').where('google', '==', true).select('friendCode'))) {
  if (doc.get('friendCode')) continue;
  if (apply) await ensureProfile(store, doc.id);
  players++;
}
for await (const doc of documents(db.collection('social').select('schema'))) {
  if (doc.get('schema') === 2) continue;
  if (apply) await store.getSocial(doc.id);
  social++;
}
console.log(apply ? '已處理' : '待更新', players, '個玩家帳號、', social, '份好友資料');
