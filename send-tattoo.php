<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
function respond(int $status, array $data): never { http_response_code($status); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
$configFile=__DIR__.'/telegram-config.php';
if(!file_exists($configFile)) respond(500,['ok'=>false,'message'=>'Не настроен telegram-config.php']);
$config=require $configFile;
$token=$config['bot_token']??'';$chatId=$config['chat_id']??'';
if(!$token||!$chatId||str_contains($token,'PUT_')) respond(500,['ok'=>false,'message'=>'Заполните токен бота и chat_id в telegram-config.php']);
$input=json_decode(file_get_contents('php://input'),true);
if(!is_array($input)) respond(400,['ok'=>false,'message'=>'Некорректный запрос']);
$name=trim((string)($input['name']??''));$contact=trim((string)($input['contact']??''));$comment=trim((string)($input['comment']??''));$data=(string)($input['tattoo']??'');
if($name===''||$contact===''||!preg_match('/^data:image\/png;base64,/', $data)) respond(400,['ok'=>false,'message'=>'Нужны имя, контакт и PNG эскиз']);
$binary=base64_decode(substr($data,strpos($data,',')+1),true);
if($binary===false||strlen($binary)>8*1024*1024) respond(400,['ok'=>false,'message'=>'PNG повреждён или слишком большой (макс. 8 МБ)']);
$tmp=tempnam(sys_get_temp_dir(),'noir_');file_put_contents($tmp,$binary);
$caption="NOIR — новая заявка\nИмя: $name\nКонтакт: $contact\nМодель/часть: ".trim((string)($input['part']??''))."\nПол: ".trim((string)($input['gender']??''))."\nКомментарий: $comment";
$ch=curl_init("https://api.telegram.org/bot{$token}/sendPhoto");
curl_setopt_array($ch,[CURLOPT_POST=>true,CURLOPT_RETURNTRANSFER=>true,CURLOPT_POSTFIELDS=>['chat_id'=>$chatId,'caption'=>$caption,'photo'=>new CURLFile($tmp,'image/png','tattoo.png')],CURLOPT_TIMEOUT=>25]);
$result=curl_exec($ch);$error=curl_error($ch);$code=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);unlink($tmp);
if($result===false||$code<200||$code>=300) respond(502,['ok'=>false,'message'=>'Telegram не принял заявку: '.($error?:'HTTP '.$code)]);
respond(200,['ok'=>true]);
