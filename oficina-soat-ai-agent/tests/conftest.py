import os

os.environ.update(
    GOOGLE_API_KEY="test-google-key",
    DATABASE_URL="postgresql://test:test@localhost:1/test",
    NODE_API_URL="http://node.test",
    NODE_API_TOKEN="test-token",
    INTERNAL_API_KEY="test-internal-key",
)
