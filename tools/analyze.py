"""python tools/analyze.py with numpy and opencv-python-headless. Source stays local."""
from pathlib import Path
import cv2 as cv, csv, numpy as np

cv.setNumThreads(2)
root=Path(__file__).resolve().parents[1]
v=cv.VideoCapture(str(next(root.glob('references/Rally*.mp4'))))
fps=v.get(cv.CAP_PROP_FPS)
dest=root/'analysis'
dest.mkdir(exist_ok=True)
with (dest/'frames.csv').open('w',newline='') as out:
    log=csv.writer(out)
    log.writerow(['frame_0','t_s','luma','mean_abs_change','hist_change','tracked','median_dx','median_dy','median_residual','possible_cut'])
    i=0
    while True:
        good, frame=v.read()
        if not good: break
        small=cv.resize(frame,(320,180),interpolation=cv.INTER_AREA)
        gray=cv.cvtColor(small,cv.COLOR_BGR2GRAY)
        hsv=cv.cvtColor(small,cv.COLOR_BGR2HSV)
        hist=cv.calcHist([hsv],[0,1,2],None,[18,4,8],[0,180,0,256,0,256])
        hist/=hist.sum()
        delta=histchange=n=0
        dx=dy=res=''
        cut=False
        if i:
            delta=cv.absdiff(gray,prev).mean()
            histchange=cv.compareHist(hist,oldhist,cv.HISTCMP_BHATTACHARYYA)
            pts=cv.goodFeaturesToTrack(prev,110,.012,8)
            if pts is not None:
                nxt,found,err=cv.calcOpticalFlowPyrLK(prev,gray,pts,None,winSize=(15,15),maxLevel=2)
                flow=(nxt-pts)[(found==1)&(err<24)]
                n=len(flow)
                if n>=6:
                    mid=np.median(flow,axis=0)
                    dx,dy=mid.round(3)
                    res=round(float(np.median(np.linalg.norm(flow-mid,axis=1))),3)
            cut=(delta>22 and histchange>.43) or (delta>32 and n<10)
        log.writerow([i,round(i/fps,5),round(gray.mean(),2),round(delta,2),round(histchange,4),n,dx,dy,res,int(cut)])
        prev,oldhist=gray,hist
        i+=1
print(i, 'frames', fps,'fps')
