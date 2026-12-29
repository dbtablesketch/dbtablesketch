//! The log lines of a test, for those that look at what a line says.

use std::io::{self, Write};
use std::sync::{Arc, Mutex};

/// Every log line of the test's own thread, which also runs its tasks.
#[derive(Clone, Default)]
pub struct CapturedLogs(Arc<Mutex<Vec<u8>>>);

impl CapturedLogs {
    pub fn lines_with(&self, part: &str) -> Vec<String> {
        let captured = self.0.lock().expect("the log buffer is not poisoned");
        String::from_utf8_lossy(&captured)
            .lines()
            .filter(|line| line.contains(part))
            .map(str::to_owned)
            .collect()
    }
}

impl Write for CapturedLogs {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let mut captured = self.0.lock().expect("the log buffer is not poisoned");
        captured.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}
