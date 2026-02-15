const cron = require('node-cron');
const { Paste } = require('../models/database');
const { deleteFromSupabase } = require('../config/supabase');

// Delete expired pastes and their files every minute
function startCleanupJob() {
  cron.schedule('* * * * *', async () => {
    try {
      const now = new Date();
      const expiredPastes = await Paste.find({ expiresAt: { $lte: now } });

      if (expiredPastes.length > 0) {
        console.log(`[Cleanup] Removing ${expiredPastes.length} expired paste(s)...`);

        for (const paste of expiredPastes) {
          if (paste.type === 'file' && paste.filePath) {
            try {
              await deleteFromSupabase(paste.filePath);
              console.log(`[Cleanup] Deleted file from storage: ${paste.fileName}`);
            } catch (err) {
              console.error(`[Cleanup] Failed to delete file: ${paste.filePath}`, err);
            }
          }
        }

        const result = await Paste.deleteMany({ expiresAt: { $lte: now } });
        console.log(`[Cleanup] Removed ${result.deletedCount} expired paste(s) from database.`);
      }
    } catch (error) {
      console.error('[Cleanup] Error during cleanup:', error);
    }
  });

  console.log('[Cleanup] Background cleanup job started (runs every minute).');
}

module.exports = startCleanupJob;
