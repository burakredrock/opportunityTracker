"""Check configuration priority without exposing or using any real API key."""
import tempfile
from pathlib import Path
from unittest.mock import patch
import app

with tempfile.TemporaryDirectory() as tmp:
    env_file = Path(tmp) / ".env"
    with patch.object(app, "ENV_FILE", env_file), patch.dict(app.os.environ, {"OPENAI_API_KEY":"terminal-dummy"}):
        assert app.openai_api_key() == "terminal-dummy"
        env_file.write_text("OPENAI_API_KEY=file-dummy\n")
        assert app.openai_api_key() == "file-dummy"
        env_file.write_text('OPENAI_API_KEY="updated-dummy"\n')
        assert app.openai_api_key() == "updated-dummy"
        env_file.write_text("OPENAI_API_KEY=\n")
        try:
            app.openai_api_key()
            raise AssertionError("Blank file key must not fall back to stale terminal credentials")
        except ValueError as exc:
            assert "OPENAI_API_KEY" in str(exc)
        env_file.unlink()
        with patch.dict(app.os.environ, {"OPENAI_API_KEY":""}):
            try:
                app.openai_api_key()
                raise AssertionError("Missing key must be rejected")
            except ValueError:
                pass
print("OpenAI .env priority, reload, fallback and missing-key checks passed")
