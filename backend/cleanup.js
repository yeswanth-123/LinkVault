require('dotenv').config();
const mongoose = require('mongoose');
const { createClient } = require('@supabase/supabase-js');

async function cleanup() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db;
  const u = await db.collection('users').deleteMany({});
  const p = await db.collection('pastes').deleteMany({});
  console.log(`Deleted: ${u.deletedCount} users, ${p.deletedCount} pastes`);
  await mongoose.disconnect();

  console.log('Cleaning Supabase...');
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
  const { data: files } = await supabase.storage.from(process.env.SUPABASE_BUCKET || 'uploads').list('', { limit: 1000 });
  if (files && files.length > 0) {
    const paths = files.map(f => f.name);
    await supabase.storage.from(process.env.SUPABASE_BUCKET || 'uploads').remove(paths);
    console.log(`Deleted ${paths.length} file(s) from Supabase.`);
  } else {
    console.log('No files in Supabase.');
  }
  console.log('Done!');
}
cleanup().catch(e => { console.error(e); process.exit(1); });
