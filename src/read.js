import fs from 'node:fs';

// Shared backlogs may be links. Check the opened file too, and never wait
// for a writer if a pipe takes its place between the two checks.
export function readText(file, limit = 20e6) {
  function check(s) {
    if (!s.isFile() || s.size > limit) throw Error('Expected a regular file within the size limit');
    return s.size;
  }
  check(fs.statSync(file));
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
  try {
    const size = check(fs.fstatSync(fd)), bytes = Buffer.allocUnsafe(size);
    let offset = 0;
    while (offset < size) {
      const n = fs.readSync(fd, bytes, offset, size - offset);
      if (!n) throw Error('File changed while reading');
      offset += n;
    }
    return bytes.toString('utf8');
  } finally { fs.closeSync(fd); }
}
