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

// ログ取得エンドポイント
router.get('/logs_read', async (req, res) => {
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

      // クエリパラメータの取得
      const limit = parseInt(req.query.limit) || 100;  // デフォルト100件
      const offset = parseInt(req.query.offset) || 0;
      const level = req.query.level;  // オプションのログレベルフィルター
      
      // クエリの構築
      let query = 'SELECT * FROM logs';
      const queryParams = [];
      let paramCount = 1;

      if (level) {
        query += ` WHERE level = $${paramCount}`;
        queryParams.push(level);
        paramCount++;
      }

      query += ` ORDER BY timestamp DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
      queryParams.push(limit, offset);

      const result = await client.query(query, queryParams);
      
      return res.status(200).json({
        logs: result.rows,
        total: result.rowCount,
        offset: offset,
        limit: limit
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
