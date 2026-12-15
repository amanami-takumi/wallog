import express from 'express';
import session from 'express-session';
import Redis from "ioredis";
import RedisStore from "connect-redis";
import pkg from 'pg';
const { Client } = pkg;
const router = express.Router();
const app = express();

// Redisクライアント作成
const redis = new Redis({
  port: 6379,
  host: "redis",
});

// express-sessionの設定
router.use(
  session({
    store: new RedisStore({ client: redis }),
    secret: 'my_secret_key',
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 1000 * 1440 * 60 * 1000,
      httpOnly: true,
      secure: false,
    },
    rolling: true,
  })
);

// ログ作成エンドポイント
router.post('/logs_create', async (req, res) => {
  // セッション確認
  if (!req.session) {
    console.error('Session object is not found.');
    return res.status(401).json({ error: 'Session object not found' });
  }

  const sessionId = req.sessionID;
  console.log(`Session ID: ${sessionId}`);

  try {
    const sessionData = await redis.get(`sess:${sessionId}`);
    
    if (!sessionData) {
      console.warn('No session data found in Redis for this session ID.');
      return res.status(401).json({ error: 'No session data found' });
    }

    const parsedSession = JSON.parse(sessionData);
    
    if (!parsedSession.username) {
      console.warn('Session exists, but username is not set.');
      return res.status(401).json({ error: 'User not logged in' });
    }

    const { level, source, message, metadata } = req.body;

    // 必須フィールドの検証
    if (!level || !message) {
      return res.status(400).json({ error: 'Level and message are required fields' });
    }

    // ログレベルの検証
    const validLevels = ['INFO', 'WARNING', 'ERROR', 'DEBUG'];
    if (!validLevels.includes(level.toUpperCase())) {
      return res.status(400).json({ error: 'Invalid log level' });
    }

    // PostgreSQLクライアント初期化
    const client = new Client({
      user: process.env.POSTGRES_USER,
      host: process.env.POSTGRES_NAME,
      database: process.env.POSTGRES_DB,
      password: process.env.POSTGRES_PASSWORD,
      port: 5432,
    });

    try {
      await client.connect();
      console.log('PostgreSQLに接続しました。');

      const query = `
        INSERT INTO logs (level, source, message, user_id, metadata)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *;
      `;

      const values = [
        level.toUpperCase(),
        source || null,
        message,
        parsedSession.username,
        metadata ? JSON.stringify(metadata) : null
      ];

      const result = await client.query(query, values);
      
      return res.status(201).json({
        success: true,
        log: result.rows[0]
      });

    } catch (err) {
      console.error('Database error:', err);
      return res.status(500).json({ error: 'Database error occurred' });
    } finally {
      await client.end();
      console.log('PostgreSQLから切断しました。');
    }

  } catch (error) {
    console.error('Error while retrieving session from Redis:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
