const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
const bucketName = process.env.SUPABASE_BUCKET || 'uploads';

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY in environment variables.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

// Upload file buffer to Supabase Storage bucket
async function uploadToSupabase(filePath, fileBuffer, contentType) {
  const { data, error } = await supabase.storage
    .from(bucketName)
    .upload(filePath, fileBuffer, {
      contentType,
      upsert: false,
    });

  if (error) {
    const msg = error.message || '';
    if (
      error.statusCode === 413 ||
      msg.includes('quota') ||
      msg.includes('storage limit') ||
      msg.includes('entity too large') ||
      msg.includes('exceeded') ||
      msg.includes('insufficient') ||
      msg.includes('not enough space')
    ) {
      const err = new Error('Storage is full. Unable to upload file. Please try again later.');
      err.isStorageFull = true;
      throw err;
    }
    throw new Error(`Supabase upload failed: ${error.message}`);
  }

  const { data: urlData } = supabase.storage
    .from(bucketName)
    .getPublicUrl(filePath);

  return {
    storagePath: data.path,
    publicUrl: urlData.publicUrl,
  };
}

// Delete file from Supabase Storage bucket
async function deleteFromSupabase(filePath) {
  const { error } = await supabase.storage
    .from(bucketName)
    .remove([filePath]);

  if (error) {
    console.error(`Supabase delete failed: ${error.message}`);
  }
}

// Download file from Supabase Storage as Buffer
async function downloadFromSupabase(filePath) {
  const { data, error } = await supabase.storage
    .from(bucketName)
    .download(filePath);

  if (error) {
    throw new Error(`Supabase download failed: ${error.message}`);
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

// Generate signed download URL with correct filename for 1 hour
async function getSignedDownloadUrl(storagePath, downloadName, expiresIn = 3600) {
  const { data, error } = await supabase.storage
    .from(bucketName)
    .createSignedUrl(storagePath, expiresIn, {
      download: downloadName,
    });

  if (error) {
    throw new Error(`Supabase signed URL failed: ${error.message}`);
  }

  return data.signedUrl;
}

module.exports = {
  supabase,
  uploadToSupabase,
  deleteFromSupabase,
  downloadFromSupabase,
  getSignedDownloadUrl,
  bucketName,
};
