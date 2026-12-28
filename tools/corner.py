"""Projected heading vs motion in the short aerial shot. Run from repo root."""
import csv, numpy as np, cv2 as cv
from pathlib import Path
# Manual nose, tail pixels at 640x360 every six frames.
marks=np.array([
[282,284,243,332],[321,249,305,300],[349,229,352,279],[362,215,389,256],
[383,210,436,243],[421,210,481,238],[444,210,512,230],[443,210,510,228],
[416,203,480,221],[378,196,444,214],[348,190,413,206],[331,182,398,200],
[345,174,410,191],[364,162,426,179]],float).reshape(-1,2,2)
v=cv.VideoCapture(str(next(Path('.').glob('references/Rally*.mp4'))))
v.set(1,7662)
m=np.eye(3)
tracks=[]
transforms=[]
for i in range(79):
    ok,im=v.read()
    gray=cv.cvtColor(cv.resize(im,(640,360)),cv.COLOR_BGR2GRAY)
    if i:
        mask=np.full(gray.shape,255,np.uint8)
        for at in [(i-1)//6,(i-1)//6+1]:
            cv.circle(mask,tuple(marks[at].mean(axis=0).astype(int)),78,0,-1)
        a=cv.goodFeaturesToTrack(prev,400,.003,7,mask=mask)
        b,st,err=cv.calcOpticalFlowPyrLK(prev,gray,a,None)
        valid=(st==1)&(err<15)
        affine,_=cv.estimateAffinePartial2D(b[valid],a[valid],ransacReprojThreshold=2)
        m=m@np.vstack([affine,[0,0,1]])
    if i%6==0:
        transforms.append(m[:2,:2].copy())
        tracks.append(marks[i//6]@m[:2,:2].T+m[:2,2])
    prev=gray
tracks=np.array(tracks)
heading=tracks[:,0]-tracks[:,1]
travel=np.gradient(tracks.mean(axis=1),axis=0)
def angle(v):return np.degrees(np.arctan2(v[:,1],v[:,0]))
with open('analysis/corner.csv','w',newline='') as f:
    w=csv.writer(f)
    w.writerow(['frame_0','t_s','nose_x','nose_y','tail_x','tail_y','projected_gap_deg','travel_unit_x','travel_unit_y'])
    for i,gap in enumerate((angle(heading)-angle(travel)+180)%360-180):
        frame=7662+6*i
        delta=np.linalg.solve(transforms[i],travel[i])
        direction=delta/np.linalg.norm(delta)
        w.writerow([frame,round(frame/v.get(5),3),*marks[i].flatten().astype(int),round(abs(gap)),*direction.round(4)])
