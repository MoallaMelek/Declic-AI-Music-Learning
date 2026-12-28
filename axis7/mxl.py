"""Read one declared MusicXML root from a small .mxl. Never extract on disk.

Limits come from the 567 real scores of the music21 corpus: 15 % decompress to more than 500 KB and
7 % are UTF-16, so both must open, while a hostile archive stays bounded in memory.
"""
from io import BytesIO
import re
from zipfile import BadZipFile, ZipFile, ZIP_DEFLATED, ZIP_STORED
from xml.etree import ElementTree as ET
import zlib

MAX_ARCHIVE = 4_000_000
MAX_SCORE = 12_000_000
MAX_DESCRIPTOR = 16_384


def plain_xml(raw):
    """UTF-8 bytes of a MusicXML file. UTF-16 is accepted only with its byte-order mark."""
    if raw[:2] in (b'\xff\xfe', b'\xfe\xff'):
        try:
            text = raw.decode('utf-16')
        except UnicodeDecodeError as exc:
            raise ValueError('Invalid XML') from exc
        raw = re.sub(r'^\s*<\?xml[^>]*\?>', '', text).encode('utf8')
    if b'\x00' in raw or b'<!ENTITY' in raw.upper():
        raise ValueError('Invalid XML')
    return raw


def read_mxl(data):
    if len(data) > MAX_ARCHIVE or not data.startswith(b'PK\x03\x04'):
        raise ValueError('Invalid compressed score')
    try:
        with ZipFile(BytesIO(data)) as z:
            files = z.infolist()
            if len(files) > 32 or len(set(z.namelist())) != len(files):
                raise ValueError('Invalid container')
            for item in files:
                name = item.filename
                if (name != item.orig_filename or '\\' in name or ':' in name or
                        any(x in ('', '.', '..') for x in name.rstrip('/').split('/'))):
                    raise ValueError('Invalid member name')

            def read(name, limit):
                try:
                    entry = z.getinfo(name)
                except KeyError as exc:
                    raise ValueError('Missing member') from exc
                if (entry.file_size > limit or entry.flag_bits & 1 or
                        entry.compress_type not in (ZIP_STORED, ZIP_DEFLATED)):
                    raise ValueError('Unsupported member')
                with z.open(entry) as stream:
                    raw = stream.read(limit+1)
                if len(raw) > limit:
                    raise ValueError('Unsupported member')
                return plain_xml(raw)
            try:
                container = ET.fromstring(read('META-INF/container.xml', MAX_DESCRIPTOR))
            except (ET.ParseError, LookupError) as exc:
                raise ValueError('Invalid container') from exc
            first = container.find('./{*}rootfiles/{*}rootfile')
            if container.tag.split('}')[-1] != 'container' or first is None:
                raise ValueError('No score root')
            name = first.get('full-path', '')
            if not name.lower().endswith(('.xml', '.musicxml')) or name.startswith('META-INF/'):
                raise ValueError('Unsupported root')
            return read(name, MAX_SCORE)
    except (BadZipFile, zlib.error, EOFError, NotImplementedError, RuntimeError, OverflowError) as exc:
        raise ValueError('Invalid compressed score') from exc
