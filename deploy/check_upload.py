from first_upload import check
from types import SimpleNamespace as NS
i=NS(id='test/example',private=True,sdk='docker',sha='version',disabled=False,siblings=[NS(rfilename='README.md')])
r=NS(hardware='cpu-basic',requested_hardware=None,storage=None)
def verify():return check(i,r,'test/example','test')
assert verify()=='version'
for obj,k,v in [(i,'private',False),(i,'sdk','static'),(i,'siblings',[NS(rfilename='app.py')]),(r,'storage','small'),
                (r,'requested_hardware','cpu-upgrade'),(r,'hardware','t4-small'),(r,'hardware',None)]:
    old=getattr(obj,k)
    setattr(obj,k,v)
    try:verify()
    except ValueError:pass
    else:raise AssertionError(k)
    setattr(obj,k,old)
print('Local upload policy fixtures passed, no network')
