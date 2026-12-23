"""Read one declared MusicXML root from a small .mxl. Never extract on disk."""
from io import BytesIO
from zipfile import ZipFile,ZIP_STORED,ZIP_DEFLATED
from xml.etree import ElementTree as ET


def read_mxl(data):
    if len(data)>500_000 or not data.startswith(b'PK\x03\x04'):
        raise ValueError('Invalid compressed score')
    with ZipFile(BytesIO(data)) as z:
        files=z.infolist()
        if len(files)>32 or len(set(z.namelist()))!=len(files):
            raise ValueError('Invalid container')
        for item in files:
            name=item.filename
            if (name!=item.orig_filename or '\\' in name or ':' in name or
                    any(x in ('','.','..') for x in name.rstrip('/').split('/'))):
                raise ValueError('Invalid member name')
        def read(name,limit):
            entry=z.getinfo(name)
            if (entry.file_size>limit or entry.flag_bits&1 or
                    entry.compress_type not in (ZIP_STORED,ZIP_DEFLATED)):
                raise ValueError('Unsupported member')
            with z.open(entry) as stream:
                raw=stream.read(limit+1)
            if len(raw)>limit or b'\x00' in raw or b'<!ENTITY' in raw.replace(b'\x00',b'').upper():
                raise ValueError('Invalid XML')
            return raw
        container=ET.fromstring(read('META-INF/container.xml',16384))
        first=container.find('./{*}rootfiles/{*}rootfile')
        if container.tag.split('}')[-1]!='container' or first is None:
            raise ValueError('No score root')
        name=first.get('full-path','')
        if not name.lower().endswith(('.xml','.musicxml')) or name.startswith('META-INF/'):
            raise ValueError('Unsupported root')
        return read(name,500_000)
