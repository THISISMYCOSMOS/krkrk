import re,tarfile
t=tarfile.open('/home/user/acc2/proof-kit-call-guard-0.1.1-rc3.tgz')
files={m.name[len('package/'):] for m in t.getmembers()}
import posixpath,os
for doc in ['README.md','README.en.md','vault/README.md','flow/README.md','lab/README.md','docs/WHEN-NOT.md','DESIGN.md']:
    s=t.extractfile('package/'+doc).read().decode()
    rel=[];paths={}
    for i,l in enumerate(s.split('\n'),1):
        for u in re.findall(r'\]\(([^)]+)\)',l):
            if u.startswith('#'): continue
            if u.startswith('http'):
                if 'github.com/thisismycosmos' in u: rel.append(('GH',i,u.split('/call-guard/')[-1]))
                continue
            p=posixpath.normpath(posixpath.join(posixpath.dirname(doc),u.split('#')[0]))
            if p not in files: rel.append(('BROKEN',i,u))
        for p in re.findall(r'`(?:node )?((?:test|docs|src|lab|audit|flow|vault|portable|support|ui|bin|demo|playground)/[^` ]*)',l):
            q=p.split(':')[0]
            if q not in files and posixpath.join(posixpath.dirname(doc),q) not in files: paths.setdefault(q,i)
    print('==',doc,rel); print(' missing paths',len(paths),[(k,v) for k,v in paths.items()])
    if doc.startswith('README'):
        for p,i in paths.items():
            if not any(c in p for c in '*{…<') and not os.path.exists('/home/user/cg/call-guard/'+p): print('  NOT IN REPO EITHER',p,i)
