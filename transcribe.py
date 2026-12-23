import sys,json
from faster_whisper import WhisperModel
model=WhisperModel(sys.argv[1],device='cpu',compute_type='int8',cpu_threads=4,local_files_only=True)
import subprocess,numpy as np
samples=np.frombuffer(subprocess.check_output([sys.argv[3],'-v','error','-i',sys.argv[2],'-ac','1','-ar','16000','-f','f32le','-'],creationflags=subprocess.CREATE_NO_WINDOW),dtype=np.float32)
segments,info=model.transcribe(samples,language="en",word_timestamps=True,beam_size=2,vad_filter=True)
out=[]
for seg in segments:
 words=[]
 for w in seg.words or []:
  words.append(w)
  if len(words)>=6 or w.word.endswith(('.',',','?','!')) or w is seg.words[-1]:
   out.append(dict(start=words[0].start,end=w.end,text=''.join(v.word for v in words).strip()))
   words=[]
print(json.dumps(out,ensure_ascii=True))
