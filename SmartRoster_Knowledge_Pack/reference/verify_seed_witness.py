"""Independent constructive witness audit for docs/14_SEED_DATA.md.
Standard library only. Not the application, heuristic or production validator.
Run: python reference/verify_seed_witness.py
"""
from collections import Counter, defaultdict
from datetime import date, timedelta

START, END = date(2026, 12, 1), date(2026, 12, 31)
GUARD_START, GUARD_END = date(2026, 11, 25), date(2027, 1, 6)
HOLIDAYS = {date(2026, 12, 25), date(2027, 1, 1)}
EMPLOYEES = list(range(1, 33))
OFF = {e: 7 if e % 2 else (4 if e == 6 else 3) for e in range(1, 21)}
OFF.update({21:7,22:7,23:7,24:3,25:7,26:7,27:1,28:3,29:7,30:7,31:7,32:7})
EXCLUSIONS = {(25,date(2026,12,9)), (25,date(2026,12,25)), (26,date(2026,12,25))}
# Key: (brand, process); value: (calendar mode, default minimum)
RULES, PRIMARY, BACKUP = {}, {}, {}

def rule(b,p,mode,minimum=1): RULES[b,p] = (mode,minimum)
def primary(e,b,p,c): PRIMARY[e,b,p]=c
def backup(e,b,p,c): BACKUP[e,b,p]=c
for i in range(1,20,2):
    for p,c in [('CS',25),('NDR',15)]:
        rule(i,p,'ALL'); primary(i,i,p,c); backup(i+1,i,p,c)
    rule(i+1,'CS','HOL' if i+1==4 else 'SUNHOL')
    primary(i+1,i+1,'CS',50); backup(i,i+1,'CS',50)
backup(5,1,'CS',25); backup(5,1,'NDR',15); backup(6,2,'CS',50)
for b,p,mode,m in [(21,'CS','SUNHOL',1),(21,'ACC','SUNHOL',1),(22,'CS','ALL',1),(22,'NDR','SUNHOL',1),(23,'NDR','SUNHOL',1),(23,'ACC','SUNHOL',1),(24,'CS','ALL',2),(24,'ACC','SUNHOL',1),(25,'CS','SUNHOL',1),(25,'ACC','SUNHOL',1),(25,'RETENTION','SUNHOL',1)]:
    rule(b,p,mode,m)
for e,b,p,c in [(21,21,'CS',40),(22,21,'ACC',40),(23,22,'CS',40),(23,22,'NDR',20),(24,22,'CS',40),(25,23,'NDR',50),(26,23,'ACC',40),(27,24,'CS',35),(27,24,'ACC',25),(28,24,'CS',35),(29,24,'CS',35),(30,25,'CS',40),(31,25,'ACC',30),(32,25,'RETENTION',30)]:
    primary(e,b,p,c)
backup(22,21,'CS',40); backup(28,24,'ACC',25)

def dates(a,b):
    return [a+timedelta(days=i) for i in range((b-a).days+1)]

def working(e,d,exclusions=EXCLUSIONS):
    return d.isoweekday()!=OFF[e] and (e,d) not in exclusions

def demand(b,p,d):
    mode,m=RULES[b,p]
    if (b,p,d)==(23,'NDR',date(2026,12,9)): return 0
    if mode!='ALL' and d in HOLIDAYS: return 0
    if mode=='SUNHOL' and d.isoweekday()==7: return 0
    if (b,p,d)==(21,'CS',date(2026,12,15)): return 2
    return m

def witness():
    plan=set()
    for d in dates(START,END):
        for e,b,p in PRIMARY:
            if working(e,d) and demand(b,p,d)>0: plan.add((e,b,p,d))
        for i in range(1,20,2):
            if d.isoweekday()==7:
                for p in ('CS','NDR'): plan.add((i+1,i,p,d))
            if d.isoweekday()==OFF[i+1] and demand(i+1,'CS',d)>0:
                plan.add((i,i+1,'CS',d))
        if d==date(2026,12,15): plan.add((22,21,'CS',d))
        if d.isoweekday()==1 and demand(24,'ACC',d)>0: plan.add((28,24,'ACC',d))
    return plan

def check(plan,exclusions=EXCLUSIONS):
    coverage=defaultdict(set); load=Counter()
    auth=PRIMARY|BACKUP
    for e,b,p,d in plan:
        assert (e,b,p) in auth and working(e,d,exclusions) and demand(b,p,d)>0, (e,b,p,d)
        coverage[b,p,d].add(e); load[e,d]+=auth[e,b,p]
    assert max(load.values(),default=0)<=100
    for e,b,p in PRIMARY:
        for d in dates(START,END):
            if working(e,d,exclusions) and demand(b,p,d)>0:
                assert (e,b,p,d) in plan, ('missing primary',e,b,p,d)
    missing={ (b,p,d):demand(b,p,d)-len(coverage[b,p,d]) for b,p in RULES for d in dates(START,END) if demand(b,p,d)>len(coverage[b,p,d]) }
    for e in EMPLOYEES:
        for w in dates(date(2026,11,30),date(2027,1,3))[::7]:
            assert sum(d.isoweekday()==OFF[e] for d in dates(w,w+timedelta(days=6)))==1
        streak=0
        for d in dates(GUARD_START,GUARD_END):
            streak=streak+1 if working(e,d,exclusions) else 0
            assert streak<=6,(e,d,streak)
    return missing, max(load.values(),default=0)

if __name__=='__main__':
    distribution=Counter(len({e for e,b2,p in PRIMARY if b2==b}) for b in range(1,26))
    assert distribution=={1:20,2:3,3:2}, distribution
    plan=witness(); missing,peak=check(plan); assert not missing, missing
    process_days=sum(demand(b,p,d)>0 for b,p in RULES for d in dates(START,END))
    required=sum(demand(b,p,d) for b,p in RULES for d in dates(START,END))
    print(f'Healthy witness: 32 employees, 25 brands, primary mix {dict(sorted(distribution.items()))}, {len(EMPLOYEES)*31} employee-days, {len(RULES)} responsibilities, {process_days} required process-days, {required} required headcount slots, {len(plan)} assignments, peak daily capacity {peak}/100, zero gaps.')
    d=date(2026,12,16); ex=EXCLUSIONS|{(1,d)}
    changed={a for a in plan if not(a[0]==1 and a[3]==d)}
    gaps,_=check(changed,ex)
    expected={(1,'CS',d):1,(1,'NDR',d):1,(2,'CS',d):1}
    assert gaps==expected,gaps
    resolved=changed|{(5,1,'CS',d),(5,1,'NDR',d),(6,2,'CS',d)}
    gaps,peak=check(resolved,ex); assert not gaps
    print(f'Cross-brand leave: 3 gaps across 2 brands; authorized combined resolution zero gaps, peak capacity {peak}/100.')
    # Multi-resource absence fixture.
    d=date(2026,12,15); ex=EXCLUSIONS|{(27,d)}
    changed={a for a in plan if not(a[0]==27 and a[3]==d)}
    gaps,_=check(changed,ex); assert gaps=={(24,'ACC',d):1},gaps
    gaps,_=check(changed|{(28,24,'ACC',d)},ex); assert not gaps
    ex=ex|{(28,d)}; changed={a for a in changed if not(a[0]==28 and a[3]==d)}
    gaps,_=check(changed,ex); assert gaps=={(24,'CS',d):1,(24,'ACC',d):1},gaps
    print('Multi-resource absence: one absent leaves CS covered; ACC backup resolves; two absent create CS and ACC gaps.')
    # Structural variant: remove B01 backup authorizations from witness and count fixed Sunday gaps.
    for key in list(BACKUP):
        if key[1]==1: del BACKUP[key]
    structural={a for a in plan if (a[0],a[1],a[2]) in (PRIMARY|BACKUP)}
    gaps,_=check(structural)
    assert len(gaps)==8 and all(b==1 and d.isoweekday()==7 for b,p,d in gaps),gaps
    print('Structural variant: B01 has 8 uncovered process-days (CS/NDR x four Sundays); no authorized backup.')
