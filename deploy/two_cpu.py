"""Windows rehearsal. Restricts this process and verifies inherited worker affinity."""
import os,sys,site,runpy
from pathlib import Path
sys.path.append(site.getusersitepackages())
import psutil
p=psutil.Process()
p.cpu_affinity([0,2])
assert p.cpu_affinity()==[0,2]
print('Logical CPUs',p.cpu_affinity(),flush=True)
target=Path(__file__).with_name('accept.py')
sys.argv[0]=str(target)
runpy.run_path(str(target),run_name='__main__')
