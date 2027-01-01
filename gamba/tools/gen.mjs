// Generates images with the local Z Image Turbo model through ComfyUI's HTTP API.
// usage: node gen.mjs jobs.json outDir     jobs: [{id, prompt, seed, w, h}]
// Finished ids are skipped, so an interrupted run can simply be started again.
import fs from 'node:fs';
import path from 'node:path';

const HOST = process.env.COMFY || 'http://127.0.0.1:8190';
const [, , jobsFile, outDir] = process.argv;
const jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });

const graph = j => ({
  1: { class_type: 'UNETLoader', inputs: { unet_name: 'z_image_turbo_int8_convrot.safetensors', weight_dtype: 'default' } },
  2: { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen_3_4b_fp8_mixed.safetensors', type: 'lumina2', device: 'default' } },
  3: { class_type: 'VAELoader', inputs: { vae_name: 'ae.safetensors' } },
  4: { class_type: 'CLIPTextEncode', inputs: { text: j.prompt, clip: ['2', 0] } },
  5: { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['4', 0] } },
  6: { class_type: 'EmptySD3LatentImage', inputs: { width: j.w, height: j.h, batch_size: 1 } },
  7: { class_type: 'ModelSamplingAuraFlow', inputs: { shift: 3, model: ['1', 0] } },
  8: { class_type: 'KSampler', inputs: { seed: j.seed, steps: j.steps || 8, cfg: 1, sampler_name: 'res_multistep', scheduler: 'simple', denoise: 1, model: ['7', 0], positive: ['4', 0], negative: ['5', 0], latent_image: ['6', 0] } },
  9: { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
  10: { class_type: 'SaveImage', inputs: { filename_prefix: 'gamba', images: ['9', 0] } },
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
for (let up = false, n = 0; !up; n++) {
  try { up = (await fetch(HOST + '/system_stats')).ok; } catch { /* still starting */ }
  if (!up) { if (n > 90) throw new Error('ComfyUI is not answering at ' + HOST); await sleep(1000); }
}
let done = 0, failed = 0;
for (const j of jobs) {
  const file = path.join(outDir, j.id + '.png');
  if (fs.existsSync(file)) { done++; continue; }
  const t = Date.now();
  try {
    const r = await (await fetch(HOST + '/prompt', { method: 'POST', body: JSON.stringify({ prompt: graph(j) }) })).json();
    if (!r.prompt_id) throw new Error(JSON.stringify(r).slice(0, 400));
    let h;
    for (;;) {
      await sleep(250);
      h = (await (await fetch(`${HOST}/history/${r.prompt_id}`)).json())[r.prompt_id];
      if (h && (h.status?.completed || h.status?.status_str === 'error')) break;
      if (Date.now() - t > 300000) throw new Error('timed out');
    }
    const im = h.outputs?.['10']?.images?.[0];
    if (!im) throw new Error(JSON.stringify(h.status).slice(0, 400));
    const q = new URLSearchParams({ filename: im.filename, subfolder: im.subfolder, type: im.type });
    fs.writeFileSync(file, Buffer.from(await (await fetch(`${HOST}/view?${q}`)).arrayBuffer()));
    done++;
    console.log(`${done}/${jobs.length} ${j.id} ${((Date.now() - t) / 1000).toFixed(1)}s`);
  } catch (e) { failed++; console.log(`FAILED ${j.id} ${e.message}`); }
}
console.log(`FINISHED ${done} ok, ${failed} failed`);
