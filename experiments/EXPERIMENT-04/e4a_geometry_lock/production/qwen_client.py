import urllib.parse, httpx
from gradio_client import Client

def _new_get_api_info(self):
    url=urllib.parse.urljoin(self.src,'/gradio_api/info')
    r=httpx.get(url,headers=self.headers,cookies=self.cookies,verify=self.ssl_verify,**self.httpx_kwargs)
    if r.is_success: return r.json()
    raise ValueError(f'api info {p.url} {r.text[:200]}')

Client._get_api_info=_new_get_api_info
